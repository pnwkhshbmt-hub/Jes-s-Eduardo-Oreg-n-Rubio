/**
 * Certificado raíz PÚBLICO de Supabase (no es un secreto), incluido en el
 * código porque las variables de entorno de Netlify tienen un límite de 4 KB.
 * Se obtiene en Supabase → Database Settings → SSL Configuration.
 * Mientras esté vacío se usa DATABASE_SSL_CA o los certificados del sistema.
 */
export const SUPABASE_ROOT_CA: string | null = null;
