<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('firstName','lastName','email','username','password','password-confirm') displayInfo=false; section>
    <#if section = "sidebar">
        <h1 class="dax-sidebar-title">Start analyzing in<br><span>minutes.</span></h1>
        <p class="dax-sidebar-desc">Join thousands of data-driven teams using DataAgentX to unlock insights faster. Connect your existing stack seamlessly.</p>

        <ul class="dax-sidebar-features">
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">rocket_launch</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>5-minute setup</h3>
                    <p>Connect your data warehouse and start querying immediately.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">group</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Team collaboration</h3>
                    <p>Share dashboards and insights across your organization.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">shield</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Enterprise security</h3>
                    <p>SOC2 compliant with role-based access controls.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">bolt</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>No-code AI workflows</h3>
                    <p>Build automated data pipelines without engineering effort.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">trending_up</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Scale with confidence</h3>
                    <p>From startup to enterprise — handles billions of rows effortlessly.</p>
                </div>
            </li>
        </ul>
    <#elseif section = "form">
        <div class="dax-card-header">
            <h2 class="dax-card-title">Create your account</h2>
            <p class="dax-card-subtitle">Start your 14-day free trial. No credit card required.</p>
        </div>

        <form id="kc-register-form" action="${url.registrationAction}" method="post">
            <div class="dax-form-row">
                <div class="form-group">
                    <label for="firstName">${msg("firstName")}</label>
                    <input type="text" id="firstName" name="firstName" value="${(register.formData.firstName!'')}"
                           placeholder="First name"
                           aria-invalid="<#if messagesPerField.existsError('firstName')>true</#if>" />
                    <#if messagesPerField.existsError('firstName')>
                        <div class="alert alert-error mt-1">
                            ${kcSanitize(messagesPerField.getFirstError('firstName'))?no_esc}
                        </div>
                    </#if>
                </div>
                <div class="form-group">
                    <label for="lastName">${msg("lastName")}</label>
                    <input type="text" id="lastName" name="lastName" value="${(register.formData.lastName!'')}"
                           placeholder="Last name"
                           aria-invalid="<#if messagesPerField.existsError('lastName')>true</#if>" />
                    <#if messagesPerField.existsError('lastName')>
                        <div class="alert alert-error mt-1">
                            ${kcSanitize(messagesPerField.getFirstError('lastName'))?no_esc}
                        </div>
                    </#if>
                </div>
            </div>

            <div class="form-group">
                <label for="email">${msg("email")}</label>
                <div class="input-icon-wrapper">
                    <span class="material-symbols-outlined field-icon" aria-hidden="true">mail</span>
                    <input type="text" id="email" name="email" value="${(register.formData.email!'')}" autocomplete="email"
                           placeholder="name@company.com"
                           aria-invalid="<#if messagesPerField.existsError('email')>true</#if>" />
                </div>
                <#if messagesPerField.existsError('email')>
                    <div class="alert alert-error mt-1">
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
                               placeholder="Choose a username"
                               aria-invalid="<#if messagesPerField.existsError('username')>true</#if>" />
                    </div>
                    <#if messagesPerField.existsError('username')>
                        <div class="alert alert-error mt-1">
                            ${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}
                        </div>
                    </#if>
                </div>
            </#if>

            <#if passwordRequired??>
                <div class="dax-form-row">
                    <div class="form-group">
                        <label for="password">${msg("password")}</label>
                        <input type="password" id="password" name="password" autocomplete="new-password"
                               placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                               aria-invalid="<#if messagesPerField.existsError('password','password-confirm')>true</#if>" />
                        <#if messagesPerField.existsError('password')>
                            <div class="alert alert-error mt-1">
                                ${kcSanitize(messagesPerField.getFirstError('password'))?no_esc}
                            </div>
                        </#if>
                    </div>
                    <div class="form-group">
                        <label for="password-confirm">${msg("passwordConfirm")}</label>
                        <input type="password" id="password-confirm" name="password-confirm" autocomplete="new-password"
                               placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                               aria-invalid="<#if messagesPerField.existsError('password-confirm')>true</#if>" />
                        <#if messagesPerField.existsError('password-confirm')>
                            <div class="alert alert-error mt-1">
                                ${kcSanitize(messagesPerField.getFirstError('password-confirm'))?no_esc}
                            </div>
                        </#if>
                    </div>
                </div>
            </#if>

            <div class="form-group mt-2">
                <input type="submit" value="${msg("doRegister")}" />
            </div>

            <div class="dax-divider">
                <span>or sign up with</span>
            </div>
            <div class="dax-social-grid">
                <#if social?? && social.providers??>
                    <#list social.providers as p>
                        <#if p.alias == "google">
                            <a class="dax-social-btn" href="${p.loginUrl}">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                                <span>Google</span>
                            </a>
                        <#elseif p.alias == "github">
                            <a class="dax-social-btn" href="${p.loginUrl}">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
                                <span>GitHub</span>
                            </a>
                        <#elseif p.alias == "gitlab">
                            <a class="dax-social-btn" href="${p.loginUrl}">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 22.167l3.833-11.8H8.167L12 22.167z" fill="#E24329"/><path d="M12 22.167L8.167 10.367H1.833L12 22.167z" fill="#FC6D26"/><path d="M1.833 10.367L.467 14.567c-.125.383.013.804.344 1.044L12 22.167 1.833 10.367z" fill="#FCA326"/><path d="M1.833 10.367h6.334L5.6 2.6c-.14-.433-.75-.433-.89 0L1.833 10.367z" fill="#E24329"/><path d="M12 22.167l3.833-11.8h6.334L12 22.167z" fill="#FC6D26"/><path d="M22.167 10.367l1.366 4.2c.125.383-.013.804-.344 1.044L12 22.167l10.167-11.8z" fill="#FCA326"/><path d="M22.167 10.367h-6.334L18.4 2.6c.14-.433.75-.433.89 0l2.877 7.767z" fill="#E24329"/></svg>
                                <span>GitLab</span>
                            </a>
                        <#else>
                            <a class="dax-social-btn" href="${p.loginUrl}">
                                <span>${p.displayName!}</span>
                            </a>
                        </#if>
                    </#list>
                <#else>
                    <a class="dax-social-btn" href="#">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                        <span>Google</span>
                    </a>
                    <a class="dax-social-btn" href="#">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
                        <span>GitHub</span>
                    </a>
                    <a class="dax-social-btn" href="#">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 22.167l3.833-11.8H8.167L12 22.167z" fill="#E24329"/><path d="M12 22.167L8.167 10.367H1.833L12 22.167z" fill="#FC6D26"/><path d="M1.833 10.367L.467 14.567c-.125.383.013.804.344 1.044L12 22.167 1.833 10.367z" fill="#FCA326"/><path d="M1.833 10.367h6.334L5.6 2.6c-.14-.433-.75-.433-.89 0L1.833 10.367z" fill="#E24329"/><path d="M12 22.167l3.833-11.8h6.334L12 22.167z" fill="#FC6D26"/><path d="M22.167 10.367l1.366 4.2c.125.383-.013.804-.344 1.044L12 22.167l10.167-11.8z" fill="#FCA326"/><path d="M22.167 10.367h-6.334L18.4 2.6c.14-.433.75-.433.89 0l2.877 7.767z" fill="#E24329"/></svg>
                        <span>GitLab</span>
                    </a>
                </#if>
            </div>

            <div class="dax-footer-link">
                Already have an account? <a href="${url.loginUrl}">Sign in</a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
