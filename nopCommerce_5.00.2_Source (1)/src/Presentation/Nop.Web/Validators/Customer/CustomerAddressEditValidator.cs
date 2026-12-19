using FluentValidation;
using Nop.Core.Domain.Common;
using Nop.Services.Directory;
using Nop.Services.Localization;
using Nop.Web.Models.Customer;
using Nop.Web.Validators.Common;

namespace Nop.Web.Validators.Customer;

public partial class CustomerAddressEditValidator : AbstractValidator<CustomerAddressEditModel>
{
    public CustomerAddressEditValidator(ILocalizationService localizationService,
        IStateProvinceService stateProvinceService,
        AddressSettings addressSettings,
        ICountryService countryService)
    {
        RuleFor(model => model.Address).SetValidator(new AddressValidator(localizationService, stateProvinceService, countryService, addressSettings));
    }
}