-- Nuevas fuentes: Metro de Sevilla, Metro de Granada y TUSSAM (urbano de Sevilla). Se activan sus combinaciones área × modo.
UPDATE "area_modes" SET "enabled" = true
WHERE ("area_id", "mode_id") IN (('sevilla', 'metro'), ('granada', 'metro'), ('sevilla', 'emt'));
