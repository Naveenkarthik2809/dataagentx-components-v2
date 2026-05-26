<#import "template.ftl" as layout>
<@layout.registrationLayout displayInfo=false displayMessage=true; section>
    <#if section = "sidebar">
        <h1 class="dax-sidebar-title">Almost<br><span>there.</span></h1>
        <p class="dax-sidebar-desc">We've sent a verification email to confirm your identity. This helps us keep your account secure.</p>

        <ul class="dax-sidebar-features">
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">mark_email_read</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Check your inbox</h3>
                    <p>Click the verification link in the email we sent.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">folder_open</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Check spam folder</h3>
                    <p>Sometimes emails end up in spam or promotions.</p>
                </div>
            </li>
        </ul>
    <#elseif section = "form">
        <div class="dax-card-header">
            <div class="dax-verify-icon">
                <span class="material-symbols-outlined">mark_email_read</span>
            </div>
            <h2 class="dax-card-title">Check your inbox</h2>
            <p class="dax-card-subtitle">We've sent a verification email. Click the link inside to continue.</p>
        </div>

        <form id="kc-verify-email-form" action="${url.loginAction}" method="post">
            <div class="form-group">
                <input type="submit" value="${msg("doClickHere")}" />
            </div>
        </form>

        <div class="dax-footer-link">
            <a href="${url.loginUrl}" style="display:inline-flex; align-items:center; gap:0.25rem;">
                <span class="material-symbols-outlined" style="font-size:1rem;">arrow_back</span>
                Back to sign in
            </a>
        </div>
    </#if>
</@layout.registrationLayout>
