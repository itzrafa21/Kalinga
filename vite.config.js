import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    plugins: [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/js/app.js',
                'resources/js/mission-create.js',
                'resources/js/mission-details.js',
                'resources/js/mission-edit.js',
                'resources/js/mission-dashboard.js',
                'resources/js/auth-guard.js',
                'resources/js/organization-dashboard.js',
                'resources/js/organization-login.js',
                'resources/js/organization-logout.js',
                'resources/js/organization-sidebar.js',
                'resources/js/organization-profile.js',
                'resources/js/organization-users.js',
                'resources/js/organization-user-logs.js',
                'resources/js/mission-map.js',
                'resources/css/org-dark-theme.css',
                'resources/js/admin-dashboard.js',
                'resources/js/admin-login.js',
                'resources/js/admin-organization-details.js',
                'resources/js/admin-mission-details.js',
                'resources/js/admin-volunteer-details.js',
                'resources/js/admin-campaign-details.js',
                'resources/js/admin-config.js',
                'resources/js/admin-hotlines.js',
                'resources/js/volunteer.js',
                'resources/js/volunteer-details.js',
                'resources/js/organization-donations.js',
                'resources/js/organization-campaign-form.js',
                'resources/js/organization-campaign-details.js',
                'resources/js/donation-checkout.js',
                'resources/js/donation-success.js',
                'resources/js/firebase.js',
                'resources/js/history-missions.js',
                'resources/js/organization-register-page.js',
                'resources/js/mission-donation-details.js',
            ],
            refresh: true,
        }),
        tailwindcss(),
    ],
});
