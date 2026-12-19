using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Nop.Core.Domain.Catalog;
using Nop.Services.Localization;

namespace Nop.Web.Controllers;

public sealed partial class LumiController
{
    private static readonly Regex CouponIntent = new(
        @"\b(?:apply|use|redeem|enter)\b.{0,55}\b(?:voucher|coupon|promo(?:tional)?(?: code)?|discount(?: code)?)\b|(?:طبق|طبّق|استخدم|ضيف|حط).{0,45}(?:خصم|فاوتشر|قسيمة|كوبون)",
        RegexOptions.IgnoreCase);
    private static readonly Regex CouponCode = new(
        @"(?<![\p{L}\p{N}_-])(?:[A-Za-z0-9_-]*[A-Za-z][A-Za-z0-9_-]*[0-9][A-Za-z0-9_-]*|[A-Z][A-Z_-]{2,49})(?![\p{L}\p{N}_-])");

    private IActionResult PrepareCouponRequest(string message, bool awaitingCoupon, bool arabic)
    {
        var intent = CouponIntent.Match(message);
        var followUp = awaitingCoupon && Regex.IsMatch(message, @"^[A-Za-z0-9_-]{2,50}[.!?]?$");
        if (!intent.Success && !followUp)
            return null;

        if (!followUp && Regex.IsMatch(message, @"\b(?:how|where)\b|كيف|وين", RegexOptions.IgnoreCase))
        {
            return Json(new
            {
                text = arabic ? "بتقدري تدخلي الكود بقسم Discount Code بالسلة، أو تبعتيلي الكود عشان أطبّقه." :
                    "Open Discount Code in your cart, or send me the code and I’ll apply it for you."
            });
        }

        var code = followUp ? message.TrimEnd('.', '!', '?') : CouponCode.Matches(message)
            .Select(match => match.Value).FirstOrDefault(value => !Regex.IsMatch(value, "^(APPLY|VOUCHER|COUPON|PROMO|DISCOUNT|CODE|CART|CHECKOUT|PLEASE|USE|REDEEM|ENTER|THE|CAN|YOU)$", RegexOptions.IgnoreCase));
        if (string.IsNullOrWhiteSpace(code) || code.Length > 50)
        {
            return Json(new
            {
                awaitingCoupon = true,
                text = arabic ? "شو كود الخصم اللي بدك أطبّقه؟" : "What voucher code should I apply?"
            });
        }

        return Json(new { couponAction = new { code, url = Url.RouteUrl("LumiApplyDiscountCoupon") } });
    }

    private static int? GetRequestedCount(string message)
    {
        var count = Regex.Match(NormalizeDigits(message),
            @"(?<![\p{L}\d])(?<count>[1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten|ثلاثة|ثلاث|أربعة|أربع|خمسة|خمس|ستة|ست)\s+(?:(?:different|more|space|illustrated|children’s|children's)\s+){0,3}(?:books?|products?|items?|options?|gifts?|recommendations?|suggestions?|كتب|منتجات|خيارات|هدايا|اقتراحات)\b",
            RegexOptions.IgnoreCase);
        if (!count.Success)
            return null;
        var value = count.Groups["count"].Value.ToLowerInvariant();
        if (int.TryParse(value, out var numeric))
            return numeric;
        return value switch
        {
            "one" => 1,
            "two" => 2,
            "three" or "ثلاثة" or "ثلاث" => 3,
            "four" or "أربعة" or "أربع" => 4,
            "five" or "خمسة" or "خمس" => 5,
            "six" or "ستة" or "ست" => 6,
            "seven" => 7,
            "eight" => 8,
            "nine" => 9,
            "ten" => 10,
            _ => null
        };
    }

    private string DescribeProduct(string shortDescription, string fullDescription)
    {
        var description = string.IsNullOrWhiteSpace(shortDescription) ? fullDescription : shortDescription;
        if (string.IsNullOrWhiteSpace(description))
            return null;

        var plainText = Regex.Replace(WebUtility.HtmlDecode(htmlFormatter.StripTags(description)), @"\s+", " ").Trim();
        if (plainText.Length <= 280)
            return plainText;

        var boundary = plainText.LastIndexOf(' ', 277);
        return plainText[..(boundary > 160 ? boundary : 277)] + "…";
    }

    private async Task<Link[]> GetCategoryPathAsync(Product product, Dictionary<int, Category> categories)
    {
        var assignments = await categoryService.GetProductCategoriesByProductIdAsync(product.Id);
        IList<Category> bestPath = [];
        var allCategories = categories.Values.ToList();
        foreach (var assignment in assignments)
        {
            if (!categories.TryGetValue(assignment.CategoryId, out var category))
                continue;
            var path = await categoryService.GetCategoryBreadCrumbAsync(category, allCategories);
            if (path.Count > bestPath.Count && path.All(entry => categories.ContainsKey(entry.Id)))
                bestPath = path;
        }

        var links = new List<Link>();
        foreach (var category in bestPath)
            links.Add(new Link(await localizationService.GetLocalizedAsync(category, entry => entry.Name),
                await nopUrl.RouteGenericUrlAsync(category)));
        return links.ToArray();
    }
}

