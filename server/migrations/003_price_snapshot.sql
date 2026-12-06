-- ціна фіксується в момент запису, щоб зміна прайсу не змінювала історичну виручку
ALTER TABLE bookings ADD COLUMN price_cents INT;
UPDATE bookings b SET price_cents = s.price_cents FROM services s WHERE s.id = b.service_id;
ALTER TABLE bookings ALTER COLUMN price_cents SET NOT NULL;
ALTER TABLE bookings ADD CONSTRAINT bookings_price_nonneg CHECK (price_cents >= 0);
