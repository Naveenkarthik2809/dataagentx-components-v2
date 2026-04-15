<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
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
    <style>
        .input-icon-wrapper {
            position: relative;
        }
        .input-icon-wrapper .field-icon {
            position: absolute;
            left: 0.875rem;
            top: 50%;
            transform: translateY(-50%);
            font-size: 20px;
            color: var(--color-outline);
            pointer-events: none;
            user-select: none;
        }
        .input-icon-wrapper input {
            padding-left: 2.75rem !important;
        }
    </style>
</head>
<body>
    <div style="display:flex; min-height:100vh; align-items:center; justify-content:center; padding:2rem;">
        <div style="width:100%; max-width:440px;">
            <!-- Brand header -->
            <div style="text-align:center; margin-bottom:2rem;">
                <h1 style="font-family:var(--font-headline); font-size:2rem; font-weight:700; color:var(--color-on-surface); letter-spacing:-0.03em; margin:0;">
                    DataAgentX
                </h1>
                <p style="font-family:var(--font-body); font-size:0.8125rem; color:var(--color-on-surface-variant); margin-top:0.625rem; line-height:1.5; letter-spacing:0.01em;">
                    Intelligent data orchestration, AI agents &amp; pipelines
                </p>
            </div>

            <!-- Card -->
            <div style="background-color:var(--color-surface-container-lowest); border:2px solid var(--color-outline-variant); box-shadow:var(--shadow-brutalist); padding:2.5rem;">

                <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                    <div class="alert alert-${message.type}" style="margin-bottom:1.25rem;">
                        ${kcSanitize(message.summary)?no_esc}
                    </div>
                </#if>

                <#nested "form">

                <#if displayInfo>
                    <div id="kc-info" style="margin-top:1.5rem;">
                        <#nested "info">
                    </div>
                </#if>
            </div>

            <!-- Footer -->
            <div style="text-align:center; margin-top:1.5rem; font-family:var(--font-body); font-size:0.6875rem; color:var(--color-outline); text-transform:uppercase; letter-spacing:0.1em;">
                Powered by DataAgentX
            </div>
        </div>
    </div>
</body>
</html>
</#macro>
