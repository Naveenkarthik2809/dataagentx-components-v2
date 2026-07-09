<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false showSidebar=true sidebarVariant="login">
<!DOCTYPE html>
<html lang="${(locale.currentLanguageTag)!'en'}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <#if properties.meta?has_content>
        <#list properties.meta?split(' ') as meta>
            <meta name="${meta?split('==')[0]}" content="${meta?split('==')[1]}"/>
        </#list>
    </#if>
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap" />
</head>
<body>
    <div class="dax-page">
        <!-- Left Sidebar with gradient animation -->
        <aside class="dax-sidebar">
            <!-- Animated gradient orbs -->
            <div class="dax-sidebar-orb dax-sidebar-orb-1"></div>
            <div class="dax-sidebar-orb dax-sidebar-orb-2"></div>
            <div class="dax-sidebar-orb dax-sidebar-orb-3"></div>

            <div class="dax-sidebar-content">
                <div class="dax-sidebar-brand">
                    <div class="dax-sidebar-brand-icon">
                        <span class="material-symbols-outlined">analytics</span>
                    </div>
                    <span class="dax-sidebar-brand-name">DataAgentX</span>
                </div>

                <#nested "sidebar">
            </div>

            <div class="dax-sidebar-footer">
                <span class="material-symbols-outlined">verified_user</span>
                Enterprise-grade security &amp; SOC2 Type II compliant
            </div>
        </aside>

        <!-- Right Main Pane (clean background) -->
        <main class="dax-main">
            <div class="dax-mobile-brand">
                <div class="dax-mobile-brand-icon">
                    <span class="material-symbols-outlined">analytics</span>
                </div>
                <span class="dax-mobile-brand-name">DataAgentX</span>
            </div>

            <div class="dax-card">
                <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                    <div class="alert alert-${message.type}">
                        ${kcSanitize(message.summary)?no_esc}
                    </div>
                </#if>

                <#nested "form">

                <#if displayInfo>
                    <div id="kc-info">
                        <#nested "info">
                    </div>
                </#if>
            </div>
        </main>
    </div>
</body>
</html>
</#macro>
