// Déclarations minimales pour les imports gérés par Vite.

declare module '*.css'

interface ImportMetaEnv {
  readonly VITE_EMAILJS_SERVICE_ID?: string
  readonly VITE_EMAILJS_TEMPLATE_ID?: string
  readonly VITE_EMAILJS_PUBLIC_KEY?: string
  readonly VITE_ADMIN_HASH?: string
  readonly VITE_ADMIN_SEL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module 'exceljs' {
  const ExcelJS: any
  export default ExcelJS
}
