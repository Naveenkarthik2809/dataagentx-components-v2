<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username','password') displayInfo=realm.password && realm.registrationAllowed && !registrationDisabled??; section>
    <#if section = "sidebar">
        <h1 class="dax-sidebar-title">Connect Your Data.<br><span>Ask Anything.</span></h1>
        <p class="dax-sidebar-desc">AI-powered analytics for Snowflake, Databricks, BigQuery, and more. Transform complex queries into simple conversations.</p>

        <ul class="dax-sidebar-features">
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">database</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Natural language to SQL</h3>
                    <p>Ask questions in plain English, get instant SQL results.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">auto_awesome</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>AI-powered agents</h3>
                    <p>Autonomous data agents that analyze, summarize, and act.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">monitoring</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Predictive analytics</h3>
                    <p>Forecast trends and surface anomalies before they matter.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">hub</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Multi-source connectors</h3>
                    <p>Unify Snowflake, BigQuery, Redshift, and 30+ sources.</p>
                </div>
            </li>
            <li class="dax-sidebar-feature">
                <div class="dax-sidebar-feature-icon">
                    <span class="material-symbols-outlined">speed</span>
                </div>
                <div class="dax-sidebar-feature-text">
                    <h3>Real-time pipelines</h3>
                    <p>Stream and transform data with sub-second latency.</p>
                </div>
            </li>
        </ul>
    <#elseif section = "form">
        <div class="dax-card-header">
            <h2 class="dax-card-title">Welcome</h2>
            <p class="dax-card-subtitle">Enter your details to access your workspace.</p>
        </div>

        <div id="kc-form">
            <div id="kc-form-wrapper">
                <#if realm.password>
                    <form id="kc-form-login" onsubmit="login.disabled = true; return true;" action="${url.loginAction}" method="post">
                        <div class="form-group">
                            <label for="username">
                                <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
                            </label>
                            <div class="input-icon-wrapper">
                                <span class="material-symbols-outlined field-icon" aria-hidden="true">mail</span>
                                <input tabindex="1" id="username" name="username" value="${(login.username!'')}" type="text"
                                       autofocus autocomplete="off" placeholder="name@company.com"
                                       aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" />
                            </div>
                            <#if messagesPerField.existsError('username','password')>
                                <div class="alert alert-error mt-1">
                                    ${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}
                                </div>
                            </#if>
                        </div>

                        <div class="form-group">
                            <label for="password">${msg("password")}</label>
                            <div class="input-icon-wrapper">
                                <span class="material-symbols-outlined field-icon" aria-hidden="true">lock</span>
                                <input tabindex="2" id="password" name="password" type="password" autocomplete="off"
                                       placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                                       aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" />
                            </div>
                        </div>

                        <div class="dax-options-row">
                            <#if realm.rememberMe && !usernameHidden??>
                                <label>
                                    <input tabindex="3" id="rememberMe" name="rememberMe" type="checkbox"
                                           <#if login.rememberMe??>checked</#if>>
                                    ${msg("rememberMe")}
                                </label>
                            </#if>
                            <#if realm.resetPasswordAllowed>
                                <a tabindex="5" href="${url.loginResetCredentialsUrl}">
                                    ${msg("doForgotPassword")}
                                </a>
                            </#if>
                        </div>

                        <div class="form-group">
                            <input tabindex="4" type="submit" name="login" id="kc-login" value="${msg("doLogIn")}" />
                        </div>
                    </form>
                </#if>
            </div>
        </div>

        <div class="dax-divider">
            <span>or continue with</span>
        </div>
        <div class="dax-social-grid">
            <#if social.providers??>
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
                <a class="dax-social-btn" href="${url.socialRegistrationUrl!'#'}">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                    <span>Google</span>
                </a>
                <a class="dax-social-btn" href="${url.socialRegistrationUrl!'#'}">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
                    <span>GitHub</span>
                </a>
                <a class="dax-social-btn" href="${url.socialRegistrationUrl!'#'}">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 22.167l3.833-11.8H8.167L12 22.167z" fill="#E24329"/><path d="M12 22.167L8.167 10.367H1.833L12 22.167z" fill="#FC6D26"/><path d="M1.833 10.367L.467 14.567c-.125.383.013.804.344 1.044L12 22.167 1.833 10.367z" fill="#FCA326"/><path d="M1.833 10.367h6.334L5.6 2.6c-.14-.433-.75-.433-.89 0L1.833 10.367z" fill="#E24329"/><path d="M12 22.167l3.833-11.8h6.334L12 22.167z" fill="#FC6D26"/><path d="M22.167 10.367l1.366 4.2c.125.383-.013.804-.344 1.044L12 22.167l10.167-11.8z" fill="#FCA326"/><path d="M22.167 10.367h-6.334L18.4 2.6c.14-.433.75-.433.89 0l2.877 7.767z" fill="#E24329"/></svg>
                    <span>GitLab</span>
                </a>
            </#if>
        </div>
    <#elseif section = "info">
        <#if realm.password && realm.registrationAllowed && !registrationDisabled??>
            <div class="dax-footer-link">
                ${msg("noAccount")} <a tabindex="6" href="${url.registrationUrl}">${msg("doRegister")}</a>
            </div>
        </#if>
    </#if>
</@layout.registrationLayout>
