# Stardrop

Stardrop is a space-themed store built on nopCommerce 5.00.2. Its collections cover space books, stargazing and photography, space toys and model kits, and space décor and gifts. The source includes Lumi, the store's shopping assistant, and the project's checkout, promotion, and gift card work.

## Run locally

1. Install the .NET 10 SDK (10.0.401 or a compatible later feature band) and set up SQL Server with access to a fresh database.
2. Clone the repository and open the source folder.

   ```powershell
   git clone https://github.com/MarwaM5/nop-commerce-project.git
   cd 'nop-commerce-project/nopCommerce_5.00.2_Source (1)'
   dotnet run --project src/Presentation/Nop.Web/Nop.Web.csproj --no-launch-profile -- --urls http://localhost:59579
   ```

3. Open http://localhost:59579 and complete the nopCommerce installer with your own admin account and database. Leave sample data unchecked if you plan to create a Stardrop catalog. The existing store's products, customer records, orders, and payment and email configuration live in its original database.
4. Use your own PayPal Sandbox and SMTP settings in the admin panel to test payments and email delivery.

## Storefront and Lumi

The standard nopCommerce theme can be used on a fresh install. The Stardrop storefront uses Terrace by Cartenvo. Obtain the compatible package from Cartenvo and install its theme and theme manager locally, preserving the Stardrop files included under `src/Presentation/Nop.Web/Themes/Terrace` and the required theme credit. A fresh database also needs the Stardrop categories and products configured in the admin.

Run `ollama pull qwen3.5:4b` with Ollama installed and running locally. With Terrace active, include `@await Html.PartialAsync("_Lumi")` in its local `Views/Shared/_Root.cshtml` immediately before the body-end widget invocation to display the chat. Lumi uses the current store catalog and the current shopper session. Add products to the local catalog before testing recommendations and cart actions.

The original nopCommerce documentation is in the [source folder](./nopCommerce_5.00.2_Source%20%281%29/README.md).
