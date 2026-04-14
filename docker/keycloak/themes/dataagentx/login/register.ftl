<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('firstName','lastName','email','username','password','password-confirm') displayInfo=false; section>
    <#if section = "form">
        <form id="kc-register-form" action="${url.registrationAction}" method="post">

            <div class="form-group">
                <label for="firstName">${msg("firstName")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">badge</span>
                    <input type="text" id="firstName" name="firstName" value="${(register.formData.firstName!'')}"
                           aria-invalid="<#if messagesPerField.existsError('firstName')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('firstName')>
                    <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                        ${kcSanitize(messagesPerField.getFirstError('firstName'))?no_esc}
                    </div>
                </#if>
            </div>

            <div class="form-group">
                <label for="lastName">${msg("lastName")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">badge</span>
                    <input type="text" id="lastName" name="lastName" value="${(register.formData.lastName!'')}"
                           aria-invalid="<#if messagesPerField.existsError('lastName')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('lastName')>
                    <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                        ${kcSanitize(messagesPerField.getFirstError('lastName'))?no_esc}
                    </div>
                </#if>
            </div>

            <div class="form-group">
                <label for="email">${msg("email")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">mail</span>
                    <input type="text" id="email" name="email" value="${(register.formData.email!'')}" autocomplete="email"
                           aria-invalid="<#if messagesPerField.existsError('email')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('email')>
                    <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                        ${kcSanitize(messagesPerField.getFirstError('email'))?no_esc}
                    </div>
                </#if>
            </div>

            <#if !realm.registrationEmailAsUsername>
                <div class="form-group">
                    <label for="username">${msg("username")}</label>
                    <div class="input-icon-wrapper">
                        <span class="material-symbols-outlined field-icon" aria-hidden="true">person</span>
                        <input type="text" id="username" name="username" value="${(register.formData.username!'')}" autocomplete="username"
                               aria-invalid="<#if messagesPerField.existsError('username')>true</#if>" />
                    </div>
                    <#if messagesPerField.existsError('username')>
                        <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                            ${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}
                        </div>
                    </#if>
                </div>
            </#if>

            <#if passwordRequired??>
                <div class="form-group">
                    <label for="password">${msg("password")}</label>
                    <div class="input-icon-wrapper">
                        <span class="material-symbols-outlined field-icon" aria-hidden="true">lock</span>
                        <input type="password" id="password" name="password" autocomplete="new-password"
                               aria-invalid="<#if messagesPerField.existsError('password','password-confirm')>true</#if>" />
                    </div>
                    <#if messagesPerField.existsError('password')>
                        <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                            ${kcSanitize(messagesPerField.getFirstError('password'))?no_esc}
                        </div>
                    </#if>
                </div>

                <div class="form-group">
                    <label for="password-confirm">${msg("passwordConfirm")}</label>
                    <div class="input-icon-wrapper">
                        <span class="material-symbols-outlined field-icon" aria-hidden="true">lock_reset</span>
                        <input type="password" id="password-confirm" name="password-confirm"
                               aria-invalid="<#if messagesPerField.existsError('password-confirm')>true</#if>" />
                    </div>
                    <#if messagesPerField.existsError('password-confirm')>
                        <div class="alert alert-error" style="margin-top:0.5rem; font-size:0.8125rem;">
                            ${kcSanitize(messagesPerField.getFirstError('password-confirm'))?no_esc}
                        </div>
                    </#if>
                </div>
            </#if>

            <div class="form-group" style="margin-top:1.5rem;">
                <input type="submit" value="${msg("doRegister")}" />
            </div>

            <div style="text-align:center; margin-top:1rem; font-size:0.875rem; color:var(--color-on-surface-variant);">
                <a href="${url.loginUrl}" style="display:inline-flex; align-items:center; gap:0.375rem;">
                    <span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">arrow_back</span>
                    Back to Login
                </a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
