-- Reads the structure of every table, view and materialized view in `public` as
-- one JSON value. Catalogue only: it never reads a row of application data.
-- Run by update-db-schema.mjs, which writes the result into /db-schema.html.
-- It can also be pasted into the Supabase SQL editor (see --from in that script).
with rel as (
  select c.oid, c.relname, c.relkind, c.reltuples
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm') and not c.relispartition
)
select json_build_object(
  'tables', (
    select json_agg(json_build_object(
      'name', rel.relname,
      'kind', case rel.relkind when 'v' then 'view' when 'm' then 'matview' else 'table' end,
      'rows', case when rel.relkind = 'v' or rel.reltuples < 0 then null else rel.reltuples::bigint end,
      'comment', obj_description(rel.oid, 'pg_class'),
      'columns', (
        select json_agg(json_build_object(
          'name', a.attname,
          'type', format_type(a.atttypid, a.atttypmod),
          'notNull', a.attnotnull,
          'default', pg_get_expr(d.adbin, d.adrelid),
          'comment', col_description(rel.oid, a.attnum)
        ) order by a.attnum)
        from pg_attribute a
        left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
        where a.attrelid = rel.oid and a.attnum > 0 and not a.attisdropped
      ),
      'pk', (
        select json_agg(att.attname order by k.ord)
        from pg_constraint con
        cross join lateral unnest(con.conkey) with ordinality as k(attnum, ord)
        join pg_attribute att on att.attrelid = con.conrelid and att.attnum = k.attnum
        where con.conrelid = rel.oid and con.contype = 'p'
      ),
      'uniques', (
        select json_agg(u.cols order by u.cols::text)
        from (
          select (
            select json_agg(att.attname order by k.ord)
            from unnest(ix.indkey::int2[]) with ordinality as k(attnum, ord)
            join pg_attribute att on att.attrelid = ix.indrelid and att.attnum = k.attnum
          ) as cols
          from pg_index ix
          where ix.indrelid = rel.oid and ix.indisunique and not ix.indisprimary
            and ix.indpred is null and ix.indexprs is null
        ) u
      ),
      'fks', (
        select json_agg(json_build_object(
          'cols', (
            select json_agg(att.attname order by k.ord)
            from unnest(con.conkey) with ordinality as k(attnum, ord)
            join pg_attribute att on att.attrelid = con.conrelid and att.attnum = k.attnum
          ),
          'refSchema', rn.nspname,
          'refTable', rc.relname,
          'refCols', (
            select json_agg(att.attname order by k.ord)
            from unnest(con.confkey) with ordinality as k(attnum, ord)
            join pg_attribute att on att.attrelid = con.confrelid and att.attnum = k.attnum
          ),
          'onDelete', case con.confdeltype
            when 'c' then 'cascade' when 'n' then 'set null' when 'd' then 'set default'
            when 'r' then 'restrict' else 'no action' end
        ) order by con.conname)
        from pg_constraint con
        join pg_class rc on rc.oid = con.confrelid
        join pg_namespace rn on rn.oid = rc.relnamespace
        where con.conrelid = rel.oid and con.contype = 'f' and con.conparentid = 0
      ),
      'checks', (
        select json_agg(pg_get_constraintdef(con.oid) order by con.conname)
        from pg_constraint con
        where con.conrelid = rel.oid and con.contype = 'c'
      ),
      'reads', (
        select json_agg(distinct src.relname)
        from pg_rewrite rw
        join pg_depend dep on dep.objid = rw.oid
          and dep.classid = 'pg_rewrite'::regclass and dep.refclassid = 'pg_class'::regclass
        join pg_class src on src.oid = dep.refobjid
        join pg_namespace sn on sn.oid = src.relnamespace
        where rw.ev_class = rel.oid and src.oid <> rel.oid and sn.nspname = 'public'
          and src.relkind in ('r', 'p', 'v', 'm') and rel.relkind in ('v', 'm')
      )
    ) order by rel.relname)
    from rel
  ),
  'enums', (
    select json_object_agg(t.typname, (
      select json_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid
    ) order by t.typname)
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype = 'e'
  )
) as schema;
