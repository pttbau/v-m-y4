// Keep the repository-managed singleton and its auth fetch/preview storage behavior.
// Public runtime configuration is supplied by the hosting environment; no secrets here.
export { supabase as cloudClient } from '@/integrations/supabase/client'
