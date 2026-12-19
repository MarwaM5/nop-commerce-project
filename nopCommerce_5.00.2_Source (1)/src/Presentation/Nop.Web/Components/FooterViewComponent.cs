using Microsoft.AspNetCore.Mvc;
using Nop.Services.Themes;
using Nop.Web.Factories;
using Nop.Web.Framework.Components;

namespace Nop.Web.Components;

public partial class FooterViewComponent : NopViewComponent
{
    protected readonly ICommonModelFactory _commonModelFactory;

    protected readonly IThemeContext _themeContext;

    public FooterViewComponent(ICommonModelFactory commonModelFactory, IThemeContext themeContext)
    {
        _commonModelFactory = commonModelFactory;
        _themeContext = themeContext;
    }

    public async Task<IViewComponentResult> InvokeAsync()
    {
        var model = await _commonModelFactory.PrepareFooterModelAsync();
        var theme = await _themeContext.GetWorkingThemeNameAsync();
        if (string.Equals(theme, "Terrace", StringComparison.OrdinalIgnoreCase))
            return await ViewAsync("~/Themes/Terrace/Views/Shared/Components/Footer/Stardrop.cshtml", model);

        return await ViewAsync(model);
    }
}