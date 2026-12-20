# Stardrop · A space-themed e-commerce store

Stardrop brings space books, stargazing gear, model kits, and space décor together in one online shop. It’s for anyone who looks up and wants to explore, from curious kids and their families to adult space enthusiasts.

## The idea

Stardrop started with a simple question: where do you shop when you love space but aren’t sure what to explore next? A reader, a first-time stargazer, and someone building a model each need a different starting point. The homepage lets shoppers explore four collections through four planets, and Lumi helps them narrow down the options.

| Collection | What you can find |
| --- | --- |
| Space Books | Illustrated stories, astronomy books, and guides to the night sky |
| Stargazing & Photography | Gear for observing and photographing the sky |
| Space Toys & Model Kits | Space-themed toys, puzzles, and builds |
| Space Décor & Gifts | Celestial lighting, wall art, and keepsakes |

## What you can do

- **Shop with Lumi.** Get recommendations based on your interests and budget, check catalog details and availability, and open product cards in the chat. Ask Lumi to add or remove cart items or save products to your wishlist.
- **Buy and check out.** Browse the catalog, save favorites, apply discount codes or gift cards, and redeem eligible reward points. PayPal Commerce can be tested in Sandbox.
- **Send a digital gift card.** Enter the recipient’s details when you buy it. Once the card is activated and email is configured, the recipient gets a code to enter in their cart.
- **Follow an order.** Check order status, open available PDF invoices, see shipment tracking when provided, and request returns on eligible orders. Lumi can help signed-in shoppers find their own orders and invoices.
- **Manage the store.** The admin panel handles the catalog, inventory, promotions, gift cards, orders, and shipments.

## Technology

| Area | Tools |
| --- | --- |
| Commerce | nopCommerce 5.00.2, ASP.NET Core MVC, C#, .NET 10 |
| Storefront | Razor, CSS, JavaScript, and Stardrop customizations for the Terrace theme by Cartenvo |
| Database | SQL Server for the local setup |
| Shopping assistant | Ollama with Qwen3.5 4B (`qwen3.5:4b`), connected to nopCommerce catalog and shopping services |
| Payments and email | PayPal Commerce and SMTP |

## Run it locally

Install the .NET 10 SDK (10.0.401 or a compatible later feature band) and have a SQL Server instance available.

```powershell
git clone https://github.com/MarwaM5/nop-commerce-project.git
cd 'nop-commerce-project/nopCommerce_5.00.2_Source (1)'
dotnet run --project src/Presentation/Nop.Web/Nop.Web.csproj --no-launch-profile -- --urls http://localhost:59579
```

Open [localhost:59579](http://localhost:59579) and complete the nopCommerce installer with a fresh database and your own admin account. Use sample data to explore the standard store, or start with an empty database to build the Stardrop catalog.

### Set up the Stardrop demo

1. **Storefront.** Install the 5.00 version of Terrace and Theme Manager from Cartenvo. Keep the Stardrop files already in `src/Presentation/Nop.Web/Themes/Terrace`. From the source folder, run the local overlay with PowerShell 7 to apply the storefront customizations to the installed theme.

   ```powershell
   & ../Apply-StardropTerrace.ps1
   ```

   Activate Terrace and create the collections and products in the admin panel. The original store database and the Terrace package are separate from this repository.
2. **Lumi.** Start Ollama and run `ollama pull qwen3.5:4b`. Open **Ask Lumi** in the storefront after applying the overlay.
3. **Checkout.** To show Pickup beside the delivery methods, enable **Display pickup in store on shipping method page** in **Configuration → Settings → Order settings**, then configure a real pickup point if your store offers pickup.
4. **Payments and email.** Build `src/NopCommerce.sln` to make the PayPal Commerce plugin available, then configure your own PayPal Sandbox account in admin. Configure SMTP and create a virtual gift card product to test sending and redemption.


## Credits

Built on [nopCommerce](https://github.com/nopSolutions/nopCommerce) with the Terrace theme by [Cartenvo](https://cartenvo.com/).
