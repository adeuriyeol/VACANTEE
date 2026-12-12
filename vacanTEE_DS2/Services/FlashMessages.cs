using Microsoft.AspNetCore.Mvc.ViewFeatures;

namespace vacanTEE_DS2.Services;

/// <summary>
/// One place for user-facing feedback. Controllers call these helpers and the layout renders
/// every key through <c>_FlashMessages</c>, so a blocked action is always visible to the user.
/// </summary>
public static class FlashMessages
{
    public const string SuccessKey = "Success";
    public const string WarningKey = "Warning";
    public const string ErrorKey = "Error";

    public static void Success(this ITempDataDictionary tempData, string message) => tempData[SuccessKey] = message;

    public static void Warning(this ITempDataDictionary tempData, string message) => tempData[WarningKey] = message;

    public static void Error(this ITempDataDictionary tempData, string message) => tempData[ErrorKey] = message;
}
