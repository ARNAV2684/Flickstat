-- Flickstat Grades linked to /player/<name with spaces> and 404'd.
--
-- The grade leaderboards build their links as `/player/${p.slug}`, and these
-- two RPCs were returning `p.normalized_name` unchanged — which contains
-- SPACES. So the homepage emitted a mix of two URL shapes, side by side:
--
--     /player/bruno-fernandes      <- from every other reader
--     /player/joao pedro           <- from the grade pools
--     /player/erling haaland       <- from the grade pools
--
-- Hyphens are the intended form. get_player_by_slug() resolves a slug with
--
--     p.normalized_name = replace(p_slug, '-', ' ')
--
-- so it expects to un-hyphenate what it is given. A spaced slug survived that
-- only by accident: replace() finds no hyphens, leaves the string alone, and
-- it happens to equal normalized_name. The moment a URL with a raw space has
-- to survive an encode/decode round trip — a Link prefetch, a client-side
-- navigation, a share, a redirect — that accident stops holding, which is why
-- the grade rows 404 on tap while the same player opens fine from anywhere
-- else on the page.
--
-- Only these two functions were affected; every other slug-emitting reader
-- already hyphenates. They are also the only two the Grades section uses,
-- which matches the report exactly: the grades are the thing that 404s.
--
-- SAFE BECAUSE THE TRANSFORM IS LOSSLESS HERE, and that was checked rather
-- than assumed: no normalized_name contains a hyphen (0 of 1,358) and none
-- contains a double space, so replace(' ', '-') is exactly reversed by the
-- replace('-', ' ') the page already does. If a hyphen ever enters
-- normalized_name this becomes ambiguous — the slug would no longer round
-- trip — so that is the invariant to protect if the normaliser changes.
--
-- Captured and patched rather than retyped: both bodies are ~3,000 characters
-- of percentile SQL and the only thing that needs to change is one column
-- expression. Retyping them to alter one line is how a percentile quietly
-- becomes wrong. The guard raises if the expression is not found, rather than
-- recreating a function with an unknown slug.
do $mig$
declare
  v_def  text;
  v_old  constant text := 'p.normalized_name as slug';
  v_new  constant text := 'replace(p.normalized_name, '' '', ''-'') as slug';
  fn     text;
begin
  foreach fn in array array['get_player_percentile_pool',
                            'get_player_role_percentile_pool']
  loop
    select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proname = fn;

    if v_def is null then
      raise exception 'function %.% not found', 'public', fn;
    end if;

    if position(v_old in v_def) = 0 then
      raise exception
        'expected "%" in %; refusing to recreate it with an unknown slug '
        'expression', v_old, fn;
    end if;

    execute replace(v_def, v_old, v_new);
  end loop;
end
$mig$;
