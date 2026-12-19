using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Orders;
using Nop.Core.Http;
using Nop.Services.Localization;
using Nop.Services.Security;
using Nop.Web.Components;

namespace Nop.Web.Controllers;

public sealed partial class LumiController
{
    private static readonly Regex ShoppingCommand = new("""
        ^\s*(?:please\s+|(?:can|could|would)\s+you\s+(?:please\s+)?|i\s+want\s+you\s+to\s+|ممكن\s+|بدي\s+)?
        (?<verb>add|put|save|remove|delete|move|[أا]?ضيف(?:يلي|ي|لي)?|حط(?:يلي|ي|لي)?|شيل(?:يلي|ي|لي)?|احذف(?:ي)?|انقل(?:ي)?)
        \s+(?:(?<quantity>[0-9٠-٩۰-۹]+)\s+(?:of\s+)?)?
        (?<target>.+?)
        (?:\s+(?:(?:to|from|in(?:to)?)\s+(?:my\s+|the\s+)?(?<list>wish\s*list|cart|basket)
            |(?:على|ع|من|إلى|في|بال)\s*(?:ال)?(?<list>سل[ةه]|ويش\s*ليست|المفضلة|wishlist)|(?<list>عالسلة|بالسلة)))?
        (?:\s+please)?[.!?؟]?\s*$
        """, RegexOptions.IgnoreCase | RegexOptions.IgnorePatternWhitespace);

    private static readonly Regex MoveToWishlist = new("""
        ^(?:(?:can|could|would)\s+you\s+|please\s+|ممكن\s+)?
        (?:
            remove\s+(?<target>.+?)\s+from\s+(?:my\s+|the\s+)?cart\s+and\s+(?:add|save|put)\s+(?:it|them)\s+(?:to|in)\s+(?:my\s+|the\s+)?wish\s*list
            |move\s+(?<target>.+?)\s+from\s+(?:my\s+|the\s+)?cart\s+to\s+(?:my\s+|the\s+)?wish\s*list
            |(?:انقل(?:ي)?|شيل(?:ي)?)\s+(?<target>.+?)\s+من\s+السل[ةه]\s+(?:(?:لـ?|إلى|على|ع)\s*(?:الـ?)?|و[أا]?ضيف(?:يه|يها|يهم)\s+(?:للـ?|عالـ?|ع)\s*)(?:wish\s*list|ويش\s*ليست|المفضلة)
        )[.!?؟]?$
        """, RegexOptions.IgnoreCase | RegexOptions.IgnorePatternWhitespace);

    private async Task<IActionResult> PrepareShoppingCommandAsync(string message, IList<Product> visible, string selectedIds, string discussedIds, bool arabic)
    {
        string Say(string en, string ar) => arabic ? ar : en;

        message = Regex.Replace(message, @"^((?:ممكن\s+|بدي\s+)?(?:[أا]?ضيف|حط|شيل)(?:ي)?)(?:هم|هن)\b", "$1 إياهم");
        var move = MoveToWishlist.Match(message);
        var command = ShoppingCommand.Match(message);
        if (!move.Success && !command.Success)
            return null;

        if (!move.Success && Regex.IsMatch(message, @"\bwhen\b|\bhow\b|\bif\b|\bwithout\b|\binstead\b|\bdon['’]?t\b|إذا|اذا|بدون", RegexOptions.IgnoreCase))
            return null;

        var verb = command.Groups["verb"].Value.ToLowerInvariant();
        var destination = command.Groups["list"].Value.ToLowerInvariant().Replace(" ", "");
        var isRemove = Regex.IsMatch(verb, @"^(remove|delete|شيل|احذف)");
        var isMove = move.Success || Regex.IsMatch(verb, @"^(move|انقل)");
        var isWishlist = move.Success || Regex.IsMatch(destination, @"wishlist|ويشليست|المفضلة") || verb == "save";

        if ((isMove && !isWishlist) || (isRemove && isWishlist && !isMove))
            return Json(new { text = Say("I can remove products from the cart, or save or move them to your Wishlist.", "بقدر أشيل منتجات من السلة أو أضيفها للـWishlist أو أنقلها إلها.") });

        var target = (move.Success ? move.Groups["target"] : command.Groups["target"]).Value.Trim();
        var lastProducts = ParseProductIds(selectedIds);
        var discussed = ParseProductIds(discussedIds);
        var matches = ResolveProducts(target, visible, lastProducts, discussed);
        if (matches.Length == 0)
        {
            return Json(new
            {
                text = Say("Which product or products? Use their full names or SKUs, or say “add both” after we discuss two.",
                    "أي منتج أو منتجات؟ ابعتي الأسماء الكاملة أو رموز SKU، أو احكي «ضيفي الاثنين» بعد ما نحكي عن منتجين.")
            });
        }

        var quantityGroup = command.Groups["quantity"];
        var quantity = 1;
        if (!move.Success && quantityGroup.Success && (!int.TryParse(NormalizeDigits(quantityGroup.Value), out quantity) || quantity is < 1 or > 99))
            return Json(new { text = Say("Enter a quantity from 1 to 99.", "اكتبي كمية من ١ لغاية ٩٩.") });

        if (isRemove && !isMove && quantityGroup.Success)
            return Json(new { text = Say("To remove the whole cart line, ask without a quantity. To change its quantity, open your cart.", "لإزالة كامل السطر، اطلبي الإزالة بدون كمية. لتعديل الكمية افتحي السلة."), links = new[] { new Link(Say("Review cart", "راجعي السلة"), Url.RouteUrl(NopRouteNames.General.CART)) } });

        var customer = await workContext.GetCurrentCustomerAsync();
        var store = await storeContext.GetCurrentStoreAsync();
        var cart = isRemove || isMove ? await shoppingCartService.GetShoppingCartAsync(customer, ShoppingCartType.ShoppingCart, store.Id) : null;
        var actions = new List<CartAction>();
        var notes = new List<string>();

        foreach (var product in matches)
        {
            var productUrl = await nopUrl.RouteGenericUrlAsync(product);
            var lines = cart?.Where(item => item.ProductId == product.Id).Take(2).ToArray();
            if (lines?.Length == 0)
            {
                notes.Add(Say($"{product.Name} is not in your cart.", $"{product.Name} مش موجود بالسلة."));
                continue;
            }
            if (lines?.Length > 1)
            {
                notes.Add(Say($"Your cart has multiple versions of {product.Name}. Choose the line in your cart.", $"في أكثر من نسخة من {product.Name} بالسلة. اختاري السطر من السلة."));
                continue;
            }

            var type = isWishlist ? ShoppingCartType.Wishlist : ShoppingCartType.ShoppingCart;
            var count = isMove ? lines[0].Quantity : quantity;
            var removeUrl = lines?.Length == 1 ? Url.Action(nameof(RemoveCartItem), "Lumi", new { itemId = lines[0].Id }) : null;
            var operation = isMove ? "move" : isRemove ? "remove" : isWishlist ? "wishlist" : "cart";
            var url = operation == "remove" ? removeUrl : Url.RouteUrl(NopRouteNames.Ajax.ADD_PRODUCT_TO_CART_CATALOG, new
            {
                productId = product.Id,
                shoppingCartTypeId = (int)type,
                quantity = count
            });

            if (isMove && (!string.IsNullOrEmpty(lines[0].AttributesXml) || product.IsRental || product.CustomerEntersPrice))
            {
                notes.Add(Say($"{product.Name} needs specific options. Open its product page to save that version.", $"{product.Name} إله خيارات خاصة. افتحي صفحته لحفظ النسخة المطلوبة."));
                continue;
            }
            actions.Add(new CartAction(product.Name, count, productUrl, url, operation, removeUrl));
        }

        return Json(new
        {
            text = string.Join('\n', notes),
            cartActions = actions,
            links = notes.Count > 0 && cart != null ? new[] { new Link(Say("Review cart", "راجعي السلة"), Url.RouteUrl(NopRouteNames.General.CART)) } : []
        });
    }

    [HttpPost("lumi/cart/remove")]
    public async Task<IActionResult> RemoveCartItem(int itemId)
    {
        if (!await permissionService.AuthorizeAsync(StandardPermission.PublicStore.ENABLE_SHOPPING_CART))
            return Forbid();

        var customer = await workContext.GetCurrentCustomerAsync();
        var store = await storeContext.GetCurrentStoreAsync();
        var cart = await shoppingCartService.GetShoppingCartAsync(customer, ShoppingCartType.ShoppingCart, store.Id);
        var item = cart.SingleOrDefault(line => line.Id == itemId);
        if (item == null)
            return Json(new { success = false, message = "That item is no longer in your cart." });

        var warnings = await shoppingCartService.UpdateShoppingCartItemAsync(customer, item.Id, item.AttributesXml,
            item.CustomerEnteredPrice, item.RentalStartDateUtc, item.RentalEndDateUtc, 0, true);
        if (warnings.Count > 0)
            return Json(new { success = false, message = warnings });

        var current = await shoppingCartService.GetShoppingCartAsync(customer, ShoppingCartType.ShoppingCart, store.Id);
        var badge = string.Format(await localizationService.GetResourceAsync("ShoppingCart.HeaderQuantity"), current.Sum(line => line.Quantity));
        var flyout = shoppingCartSettings.MiniShoppingCartEnabled
            ? await RenderViewComponentToStringAsync(typeof(FlyoutShoppingCartViewComponent))
            : "";
        return Json(new { success = true, updatetopcartsectionhtml = badge, updateflyoutcartsectionhtml = flyout });
    }

    private static Product[] ResolveProducts(string target, IList<Product> products, int[] lastProducts, int[] discussed)
    {
        var normalized = target.Trim().ToLowerInvariant();
        var remembered = discussed.Length == 0 ? lastProducts : discussed;
        var referenceIds = normalized switch
        {
            "it" or "that" or "that one" or "هذا" or "هاي" or "هاد" or "اياه" or "إياه" when lastProducts.Length == 1 => lastProducts,
            "them" or "all of them" or "those" or "these" or "these products" or "all those products" or "إياهم" or "اياهم" or "هدول" or "كلهم" => remembered,
            "both" or "both of them" or "both products" or "الاثنين" or "الإثنين" or "التنين" when remembered.Length >= 2 => remembered.TakeLast(2).ToArray(),
            "all three" or "the three" or "الثلاثة" or "التلاتة" when remembered.Length >= 3 => remembered.TakeLast(3).ToArray(),
            _ => null
        };

        if (referenceIds != null)
            return referenceIds.Select(id => products.FirstOrDefault(product => product.Id == id))
                .Where(product => product != null).Take(6).ToArray() is var resolved && resolved.Length == referenceIds.Length ? resolved : [];

        var full = MatchProducts(target, products);
        if (full.Length > 0)
            return full.Length == 1 ? full : [];

        var names = Regex.Split(target, @"\s*,\s*|\s*،\s*|\s+(?:and|و)\s+|\s+و(?=[\p{L}\d])", RegexOptions.IgnoreCase);
        if (names.Length is < 2 or > 6)
            return [];

        var singles = names.Select(name => MatchProducts(name, products)).ToArray();
        return singles.All(set => set.Length == 1) ? singles.Select(set => set[0]).DistinctBy(product => product.Id).ToArray() : [];
    }

    private static Product[] MatchProducts(string subject, IList<Product> products)
    {
        var exact = subject.Trim().Trim('"', '“', '”', '«', '»').Trim();
        var withoutArticle = Regex.Replace(exact, @"^(?:the|an?)\s+", "", RegexOptions.IgnoreCase);
        return products.Where(product => string.Equals(product.Name, exact, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(product.Name, withoutArticle, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(product.Sku, exact, StringComparison.OrdinalIgnoreCase)).Take(2).ToArray();
    }

    private static int[] ParseProductIds(string ids) => (ids ?? "").Split(',')
        .Select(id => int.TryParse(id, out var value) ? value : 0).Where(id => id > 0).Distinct().Take(6).ToArray();

    private static string NormalizeDigits(string value) => string.Concat(value.Select(character =>
        character is >= '٠' and <= '٩' ? (char)('0' + character - '٠') :
        character is >= '۰' and <= '۹' ? (char)('0' + character - '۰') : character));

    private sealed record CartAction(
        [property: Newtonsoft.Json.JsonProperty("name")] string Name,
        [property: Newtonsoft.Json.JsonProperty("quantity")] int Quantity,
        [property: Newtonsoft.Json.JsonProperty("productUrl")] string ProductUrl,
        [property: Newtonsoft.Json.JsonProperty("url")] string Url,
        [property: Newtonsoft.Json.JsonProperty("operation")] string Operation,
        [property: Newtonsoft.Json.JsonProperty("removeUrl")] string RemoveUrl);
}

