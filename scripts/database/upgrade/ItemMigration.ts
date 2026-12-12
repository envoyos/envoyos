export const seed = `
  CREATE SCHEMA demo;
  CREATE TABLE demo.items (id bigint PRIMARY KEY, body text NOT NULL);
  INSERT INTO demo.items SELECT id, 'item ' || id FROM generate_series(3, 21, 3) AS id;
`

export const expand = `
  ALTER TABLE demo.items ADD COLUMN document jsonb;
  CREATE TABLE demo.progress (cursor_id bigint NOT NULL);
  INSERT INTO demo.progress VALUES (0);
`

export const readers = `
  SELECT count(*),
         count(*) FILTER (WHERE body = 'item ' || id),
         count(*) FILTER (WHERE coalesce(document ->> 'text', body) = 'item ' || id)
  FROM demo.items
`

export const backfill = `
  WITH batch AS (
    SELECT id FROM demo.items
    WHERE id > (SELECT cursor_id FROM demo.progress)
      AND document IS NULL
    ORDER BY id LIMIT 3
    FOR UPDATE
  ), converted AS (
    UPDATE demo.items AS item SET document = jsonb_build_object('text', item.body)
    FROM batch WHERE item.id = batch.id
    RETURNING item.id
  )
  UPDATE demo.progress SET cursor_id = (SELECT max(id) FROM converted)
  WHERE EXISTS (SELECT FROM converted)
  RETURNING cursor_id
`

export const requireDocument = `
  ALTER TABLE demo.items ALTER COLUMN document SET NOT NULL;
  DROP TABLE demo.progress;
`

export const contract = "ALTER TABLE demo.items DROP COLUMN body"

export const fresh = `
  CREATE SCHEMA demo;
  CREATE TABLE demo.items (id bigint PRIMARY KEY, document jsonb NOT NULL);
`
