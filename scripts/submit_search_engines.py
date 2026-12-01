#!/usr/bin/env python3
"""
Ping major search engines with the live sitemap URL.
"""
import urllib.request
import urllib.parse
import sys

SITEMAP_URL = "https://replayx.duckdns.org/sitemap.xml"

ENDPOINTS = [
    ("Google", f"https://www.google.com/ping?sitemap={urllib.parse.quote(SITEMAP_URL, safe='')}"),
    ("Bing", f"https://www.bing.com/ping?sitemap={urllib.parse.quote(SITEMAP_URL, safe='')}"),
]

def submit():
    print(f"Submitting sitemap: {SITEMAP_URL}")
    for engine, url in ENDPOINTS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; ReplayXBot/1.0)"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                print(f"[{engine}] Pinged successfully: HTTP {resp.status}")
        except Exception as e:
            print(f"[{engine}] Notice: {e}")

    print("\nSearch engine submission attempt completed.")
    print("Next manual steps for Google Search Console & Bing Webmaster:")
    print("1. Google Search Console: https://search.google.com/search-console")
    print("   Add property: https://replayx.duckdns.org and submit sitemap URL: https://replayx.duckdns.org/sitemap.xml")
    print("2. Bing Webmaster Tools: https://www.bing.com/webmasters")
    print("   Add site & submit sitemap URL.")

if __name__ == "__main__":
    submit()
