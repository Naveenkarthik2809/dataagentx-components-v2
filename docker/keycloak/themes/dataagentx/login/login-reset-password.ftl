<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username') displayInfo=false; section>
    <#if section = "sidebar">
        <h1 class="dax-sidebar-title">Forgot your<br><span>password?</span></h1>
        <p class="dax-sidebar-desc">No worries. Enter your email and we'll send you a secure link to reset your password and get back to your data.</p>

        <ul class="dax-sidebar-features">
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">mail</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Check your inbox</h3>
                    <p>We'll send a reset link to your registered email.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">timer</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Link expires in 24h</h3>
                    <p>For security, reset links are time-limited.</p>
                </div>
            </li>
        </ul>
    <#elseif section = "form">
        <div class="dax-card-header">
            <div class="dax-verify-icon">
                <span class="material-symbols-outlined">lock_reset</span>
            </div>
            <h2 class="dax-card-title">Reset password</h2>
            <p class="dax-card-subtitle">Enter your email and we'll send you instructions.</p>
        </div>

        <form id="kc-reset-password-form" action="${url.loginAction}" method="post">
            <div class="form-group">
                <label for="username">
                    <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
                </label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">mail</span>
                    <input type="text" id="username" name="username" autofocus placeholder="name@company.com"
                           aria-invalid="<#if messagesPerField.existsError('username')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('username')>
                    <div class="alert alert-error mt-1">
                        ${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}
                    </div>
                </#if>
            </div>

            <div class="form-group mt-2">
                <input type="submit" value="${msg("doSubmit")}" />
            </div>

            <div class="dax-footer-link">
                <a href="${url.loginUrl}" style="display:inline-flex; align-items:center; gap:0.25rem;">
                    <span class="material-symbols-outlined" style="font-size:1rem;">arrow_back</span>
                    Back to sign in
                </a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
