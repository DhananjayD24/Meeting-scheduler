BEGIN;
-- Copy each host interval once for each of their existing links.
CREATE TEMP TABLE inherited_hours ON COMMIT DROP AS
SELECT e.id AS "eventId", a.weekday, a."start", a."end"
FROM "Availability" a JOIN "EventType" e ON e."hostId" = a."hostId";

-- Preserve unattached schedules for hosts who had not created a link.
DO $$
BEGIN
  IF EXISTS (SELECT FROM "Availability" a WHERE NOT EXISTS
    (SELECT FROM "EventType" e WHERE e."hostId" = a."hostId")) THEN
    CREATE SCHEMA IF NOT EXISTS scheduler_archive;
    CREATE TABLE scheduler_archive.unattached_hours AS
      SELECT * FROM "Availability" a WHERE NOT EXISTS
        (SELECT FROM "EventType" e WHERE e."hostId" = a."hostId");
  END IF;
END $$;

DELETE FROM "Availability";
-- Dropping hostId also drops its old unique and exclusion constraints.
ALTER TABLE "Availability" DROP COLUMN "hostId",
  ADD COLUMN "eventId" integer NOT NULL REFERENCES "EventType"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
CREATE UNIQUE INDEX "Availability_eventId_weekday_start_key"
  ON "Availability" ("eventId", weekday, "start");
ALTER TABLE "Availability" ADD EXCLUDE USING gist
  ("eventId" WITH =, weekday WITH =, int4range("start","end") WITH &&);

INSERT INTO "Availability" ("eventId", weekday, "start", "end")
SELECT * FROM inherited_hours;
COMMIT;
