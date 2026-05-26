<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('password','password-confirm') displayInfo=false; section>
    <#if section = "sidebar">
        <h1 class="dax-sidebar-title">Set a new<br><span>password.</span></h1>
        <p class="dax-sidebar-desc">Choose a strong password to keep your data secure. Use a mix of letters, numbers, and special characters.</p>

        <ul class="dax-sidebar-features">
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">password</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Strong passwords</h3>
                    <p>At least 8 characters with mixed case and symbols.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">security</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Encrypted storage</h3>
                    <p>Your credentials are hashed and never stored in plain text.</p>
                </div>
            </li>
        </ul>
    <#elseif section = "form">
        <div class="dax-card-header">
            <div class="dax-verify-icon">
                <span class="material-symbols-outlined">lock_reset</span>
            </div>
            <h2 class="dax-card-title">Update password</h2>
            <p class="dax-card-subtitle">Please enter your new password below.</p>
        </div>

        <form id="kc-passwd-update-form" action="${url.loginAction}" method="post">
            <input type="text" id="username" name="username" value="${username}" autocomplete="username" readonly="readonly" style="display:none;" />

            <div class="form-group">
                <label for="password-new">${msg("passwordNew")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">lock</span>
                    <input type="password" id="password-new" name="password-new" autofocus autocomplete="new-password"
                           placeholder="Enter new password"
                           aria-invalid="<#if messagesPerField.existsError('password','password-confirm')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('password')>
                    <div class="alert alert-error mt-1">
                        ${kcSanitize(messagesPerField.getFirstError('password'))?no_esc}
                    </div>
                </#if>
            </div>

            <div class="form-group">
                <label for="password-confirm">${msg("passwordConfirm")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">lock_reset</span>
                    <input type="password" id="password-confirm" name="password-confirm" autocomplete="new-password"
                           placeholder="Confirm new password"
                           aria-invalid="<#if messagesPerField.existsError('password-confirm')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('password-confirm')>
                    <div class="alert alert-error mt-1">
                        ${kcSanitize(messagesPerField.getFirstError('password-confirm'))?no_esc}
                    </div>
                </#if>
            </div>

            <div class="form-group mt-2">
                <#if isAppInitiatedAction??>
                    <input type="submit" value="${msg("doSubmit")}" />
                    <button type="submit" name="cancel-aia" value="true" class="btn-default" style="width:100%; margin-top:0.625rem;">
                        ${msg("doCancel")}
                    </button>
                <#else>
                    <input type="submit" value="${msg("doSubmit")}" />
                </#if>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
