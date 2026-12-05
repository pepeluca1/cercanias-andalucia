-- Conserva lo que ya estaba configurado en `regions` (zonas por modo) pasándolo a los nuevos maestros.
INSERT INTO "modes" ("id","default_name","name","enabled","sort_order") VALUES
	('train','Cercanías','Cercanías',true,0),
	('metro','Metro','Metro',true,1),
	('emt','Urbano','Urbano',true,2),
	('bus','Metropolitano','Metropolitano',true,3)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "areas" ("id","default_name","name","enabled","sort_order")
	SELECT "id","default_name","name",true,"sort_order" FROM "regions" WHERE "mode" = 'bus'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "area_modes" ("area_id","mode_id","enabled")
	SELECT r."id", r."mode", r."enabled" FROM "regions" r WHERE r."id" IN (SELECT "id" FROM "areas")
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DROP TABLE "regions" CASCADE;
