CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Booking"
 ADD CHECK ("start" < "end"),
 ADD CONSTRAINT host_no_overlap EXCLUDE USING gist
 ("hostId" WITH =, tstzrange("start","end",'[)') WITH &&)
 WHERE (status = 'CONFIRMED');
ALTER TABLE "Availability"
 ADD CHECK (weekday BETWEEN 1 AND 7 AND "start" >= 0 AND "start" < "end" AND "end" <= 1440),
 ADD EXCLUDE USING gist ("hostId" WITH =, weekday WITH =, int4range("start","end") WITH &&);
