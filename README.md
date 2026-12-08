# React + TypeScript + Vite

## Local setup

1. `npm install`
2. Create a [Supabase](https://supabase.com) project, then open **SQL Editor** and run [supabase/schema.sql](supabase/schema.sql) once to create the tables.
3. Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` — from Supabase Project Settings > API
   - `VITE_SHEETS_WEB_APP_URL` — optional, see [google-apps-script/README.md](google-apps-script/README.md)
4. `npm run dev` — new signups are inactive service accounts. An existing admin must activate them using `set_staff_role`; only an admin can grant admin access. There is no seeded login.

Admins can access all pages. Service users can access only Dashboard and Service; their dashboard shows a welcome message. If legacy stock accounts exist, reassign them before applying the two-role migration.

For email confirmation, set the Supabase Authentication URL Configuration **Site URL** to the production app URL and add the app URLs (including development URLs, if needed) to **Redirect URLs**. Signup requests redirect back to the app origin where signup started; Supabase must allow that URL or it falls back to the Site URL. Use `{{ .ConfirmationURL }}` in the confirmation email template. Configuration changes apply to newly sent emails.

On the Service page, Urgent includes only open requests whose complaint date is more than five calendar days ago. The Urgent count appears when there are matching requests. These requests retain their Open status in the table and are also included in the Open count and filter. Existing manually marked Urgent statuses are retained until changed, appear as legacy statuses in the table, and are not included in the Urgent count.

New service serial numbers use `SN` followed by the current year in India and a per-year number padded to at least three digits, for example `SN2026001`. Existing serial numbers remain unchanged.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
