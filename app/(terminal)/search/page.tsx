"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Globe2, Search as SearchIcon } from "lucide-react";
import { fetchJson } from "@/lib/hooks/use-async-data";
import type { SearchResponse } from "@/lib/search/service";
import { PageHeader } from "@/components/layout/page-header";
import { NewsCard } from "@/components/finance/news-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, DataSourceChip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

function SearchView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(requestedQuery);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(async (value: string) => {
    const requestId = ++requestSequence.current;
    const clean = value.trim();
    if (!clean) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setData(null);
    setError(null);
    try {
      const result = await fetchJson<SearchResponse>(`/api/search?q=${encodeURIComponent(clean)}&web=1`);
      if (requestId === requestSequence.current) setData(result);
    } catch (err) {
      if (requestId === requestSequence.current) {
        setError(err instanceof Error ? err.message : "Search failed.");
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQuery(requestedQuery);
    void load(requestedQuery);
    return () => {
      requestSequence.current += 1;
    };
  }, [requestedQuery, load]);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    if (clean === requestedQuery) void load(clean);
    else router.push(`/search?q=${encodeURIComponent(clean)}`);
  };

  const hasLocalResults = Boolean(data && (data.companies.length || data.stories.length || data.pages.length));
  const hasWebResults = Boolean(data?.webResults.length);

  return (
    <div className="max-w-6xl space-y-5">
      <PageHeader
        title="Search"
        description="Search the FinSight universe, headlines, navigation, and the wider web."
      />

      <Card>
        <CardContent className="pt-4">
          <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="full-search" className="sr-only">Search all sources</label>
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
              <Input
                id="full-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search companies, news, or any topic…"
                className="pl-9"
              />
            </div>
            <Button type="submit" loading={loading}>
              <Globe2 className="h-3.5 w-3.5" aria-hidden />
              Search all sources
            </Button>
          </form>
          <p className="mt-2 text-2xs text-faint">
            Web search runs only after you submit. Tavily usage may consume provider credits.
          </p>
        </CardContent>
      </Card>

      {error && <ErrorState description={error} onRetry={() => load(requestedQuery)} />}

      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-muted">
              Results for <span className="font-medium text-foreground">“{data.query}”</span>
            </div>
            {data.webSource && <DataSourceChip source={data.webSource} />}
          </div>

          {data.webMessage && (
            <div className="rounded-md border border-border bg-surface px-3.5 py-2.5 text-xs text-muted">
              {data.webMessage}
              {data.webMessage.includes("Settings") && (
                <Link href="/settings" className="ml-1 text-accent underline-offset-2 hover:underline">Configure provider</Link>
              )}
            </div>
          )}

          {hasWebResults && (
            <section aria-labelledby="web-results-title" className="space-y-3">
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-accent" aria-hidden />
                <h2 id="web-results-title" className="text-sm font-semibold text-foreground">Web results</h2>
                <Badge variant="muted">{data.webResults.length}</Badge>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.webResults.map((hit) => (
                  <Card key={hit.url}>
                    <CardContent className="pt-4">
                      <a href={hit.url} target="_blank" rel="noreferrer" className="group flex items-start gap-2 text-sm font-medium text-foreground hover:text-accent">
                        <span className="min-w-0 flex-1">{hit.title}</span>
                        <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint group-hover:text-accent" aria-hidden />
                      </a>
                      <div className="mt-1 truncate text-2xs text-positive">{new URL(hit.url).hostname}</div>
                      {hit.content && <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-secondary">{hit.content}</p>}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {!!data.companies.length && (
            <section aria-labelledby="company-results-title" className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 id="company-results-title" className="text-sm font-semibold text-foreground">Companies</h2>
                <Badge variant="muted">{data.companies.length}</Badge>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.companies.map((company) => (
                  <Link key={company.symbol} href={`/companies?symbol=${encodeURIComponent(company.symbol)}`} className="rounded-md border border-border bg-card px-3.5 py-3 transition-colors hover:border-accent-border">
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-xs font-semibold text-foreground">{company.symbol}</span>
                      <span className={cn("tnum text-xs", company.changePercent >= 0 ? "text-positive" : "text-negative")}>{formatPercent(company.changePercent)}</span>
                    </div>
                    <div className="mt-1 truncate text-xs text-muted">{company.name}</div>
                    <div className="mt-2 tnum text-sm text-foreground">{formatPrice(company.price, company.currency)}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {!!data.stories.length && (
            <section aria-labelledby="news-results-title" className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 id="news-results-title" className="text-sm font-semibold text-foreground">News</h2>
                <Badge variant="muted">{data.stories.length}</Badge>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.stories.map((story) => <NewsCard key={story.id} story={story} />)}
              </div>
            </section>
          )}

          {!!data.pages.length && (
            <section aria-labelledby="page-results-title" className="space-y-3">
              <h2 id="page-results-title" className="text-sm font-semibold text-foreground">FinSight pages</h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.pages.map((page) => (
                  <Link key={page.href} href={page.href} className="rounded-md border border-border bg-card px-3.5 py-3 hover:border-accent-border">
                    <div className="text-xs font-medium text-foreground">{page.label}</div>
                    <div className="mt-1 text-2xs text-muted">{page.hint}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {!loading && !hasLocalResults && !hasWebResults && (
            <EmptyState title="No results found" description={data.webMessage ?? "Try a company name, ticker, or a broader search."} />
          )}

          {hasLocalResults && (
            <Link href={`/research?q=${encodeURIComponent(data.query)}`} className="inline-flex text-xs text-accent underline-offset-2 hover:underline">
              Ask Research to analyze this query
            </Link>
          )}
        </>
      )}

      {loading && !data && <Card><CardHeader><CardTitle>Searching</CardTitle></CardHeader></Card>}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="max-w-6xl text-sm text-muted">Loading search…</div>}>
      <SearchView />
    </Suspense>
  );
}
