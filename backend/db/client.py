"""
Lens Data Platform — Supabase Client
======================================
Single reusable Supabase client instance.
Every module imports from here instead of creating its own.

Usage:
    from db.client import supabase
    supabase.table("raw_transfermarkt_players").select("*").execute()
"""

from supabase import create_client, Client
from config.settings import SUPABASE_URL, SUPABASE_KEY

if not SUPABASE_URL or not SUPABASE_KEY:
    raise EnvironmentError(
        "Missing SUPABASE_URL or SUPABASE_KEY. "
        "Copy .env.example to .env and fill in your credentials."
    )

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
