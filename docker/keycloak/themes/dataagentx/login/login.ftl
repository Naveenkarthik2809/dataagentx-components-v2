<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username','password') displayInfo=realm.password && realm.registrationAllowed && !registrationDisabled??; section>
    <#if section = "form">
        <div id="kc-form">
            <div id="kc-form-wrapper">
                <#if realm.password>
                    <form id="kc-form-login" onsubmit="login.disabled = true; return true;" action="${url.loginAction}" method="post">

                        <div class="form-group">
                            <label for="username">
                                <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
                            </label>
                            <div class="input-icon-wrapper">
                                <span class="material-symbols-outlined field-icon" aria-hidden="true">person</span>
                                <input tabindex="1" id="username" name="username" value="${(login.username!'')}" type="text"
                                       autofocus autocomplete="off"
                                       aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" />
                            </div>
                            <#if messagesPerField.existsError('username','password')>
                                <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                                    ${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}
                                </div>
                            </#if>
                        </div>

                        <div class="form-group">
                            <label for="password">${msg("password")}</label>
                            <div class="input-icon-wrapper">
                                <span class="material-symbols-outlined field-icon" aria-hidden="true">lock</span>
                                <input tabindex="2" id="password" name="password" type="password" autocomplete="off"
                                       aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" />
                            </div>
                        </div>

                        <div class="form-group" style="display:flex; align-items:center; justify-content:space-between; font-size:0.8125rem;">
                            <#if realm.rememberMe && !usernameHidden??>
                                <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer; text-transform:none; font-weight:500;">
                                    <input tabindex="3" id="rememberMe" name="rememberMe" type="checkbox"
                                           <#if login.rememberMe??>checked</#if>>
                                    ${msg("rememberMe")}
                                </label>
                            </#if>
                            <#if realm.resetPasswordAllowed>
                                <a tabindex="5" href="${url.loginResetCredentialsUrl}" style="font-size:0.8125rem;">
                                    ${msg("doForgotPassword")}
                                </a>
                            </#if>
                        </div>

                        <div class="form-group" style="margin-top:1.5rem;">
                            <input tabindex="4" type="submit" name="login" id="kc-login" value="${msg("doLogIn")}" />
                        </div>
                    </form>
                </#if>
            </div>
        </div>
    <#elseif section = "info">
        <#if realm.password && realm.registrationAllowed && !registrationDisabled??>
            <div style="text-align:center; font-size:0.875rem; color:var(--color-on-surface-variant);">
                ${msg("noAccount")}
                <a tabindex="6" href="${url.registrationUrl}" style="font-weight:700;">
                    ${msg("doRegister")}
                </a>
            </div>
        </#if>
    </#if>
</@layout.registrationLayout>
