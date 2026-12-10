/**
 * Build-time inject: landing/company.json → HTML (JSON-LD, footer, legal)
 * + landing/indexation.json → meta robots + public/robots.txt
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

export type CompanyConfig = {
  legalName: string
  tradeName: string
  nif: string
  address: string
  postalCode: string
  city: string
  region: string
  country: string
  email: string
  phoneDisplay: string
  phoneE164: string
  siteUrl: string
  priceMonthlyEur: number
  maxProfessionals: number
  note?: string
}

export type IndexationConfig = {
  publicLaunch: boolean
  /** Self-service trial signup. Closed until real OTP provider + launch. */
  signupOpen?: boolean
  /** Stripe Checkout / Portal. Closed until Patrick wires keys + flips flag. */
  paymentsOpen?: boolean
  note?: string
}

/** Neutral closed copy (no mailto). Kept for any legacy callers / docs. */
export const SIGNUP_SOON_MESSAGE = 'Registro disponible muy pronto'

/**
 * Trial CTAs always point at `/registro`. Closed signup is handled inside the
 * registro flow («Registro disponible muy pronto») — never rewrite to mailto.
 * «¿Más de 5 profesionales? Escríbenos» stays untouched on the landing.
 */
export function injectSignupCtas(
  html: string,
  _signupOpen: boolean,
  _contactEmail: string,
): string {
  return html
    .replaceAll('href="/app/?signup=1"', 'href="/registro"')
    .replaceAll("href='/app/?signup=1'", "href='/registro'")
}

function loadJson<T>(rootDir: string, rel: string): T {
  return JSON.parse(readFileSync(resolve(rootDir, rel), 'utf8')) as T
}

export function loadCompany(rootDir: string): CompanyConfig {
  return loadJson<CompanyConfig>(rootDir, 'landing/company.json')
}

export function loadIndexation(rootDir: string): IndexationConfig {
  return loadJson<IndexationConfig>(rootDir, 'landing/indexation.json')
}

function phoneTelHref(e164: string): string {
  const digits = e164.replace(/\D/g, '')
  return `+${digits}`
}

/** Replace {{company.key}} and a few derived tokens in HTML. */
export function injectCompanyHtml(html: string, company: CompanyConfig): string {
  const map: Record<string, string> = {
    legalName: company.legalName,
    tradeName: company.tradeName,
    nif: company.nif,
    address: company.address,
    postalCode: company.postalCode,
    city: company.city,
    region: company.region,
    country: company.country,
    email: company.email,
    phoneDisplay: company.phoneDisplay,
    phoneE164: company.phoneE164,
    siteUrl: company.siteUrl.replace(/\/$/, ''),
    priceMonthlyEur: String(company.priceMonthlyEur),
    maxProfessionals: String(company.maxProfessionals),
    fullAddress: `${company.address}, ${company.postalCode} ${company.city}`,
    phoneTel: phoneTelHref(company.phoneE164),
  }
  return html.replace(/\{\{company\.(\w+)\}\}/g, (_m, key: string) => {
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key]! : _m
  })
}

export function robotsMetaContent(publicLaunch: boolean): string {
  return publicLaunch ? 'index, follow' : 'noindex, nofollow'
}

export function injectRobotsMeta(html: string, publicLaunch: boolean): string {
  const content = robotsMetaContent(publicLaunch)
  if (/name=["']robots["']/i.test(html)) {
    return html.replace(
      /<meta\s+name=["']robots["']\s+content=["'][^"']*["']\s*\/?>/i,
      `<meta name="robots" content="${content}" />`,
    )
  }
  return html.replace(
    /<head([^>]*)>/i,
    `<head$1>\n    <meta name="robots" content="${content}" />`,
  )
}

export function robotsTxtBody(company: CompanyConfig, publicLaunch: boolean): string {
  const site = company.siteUrl.replace(/\/$/, '')
  if (publicLaunch) {
    return [
      'User-agent: *',
      'Allow: /',
      '',
      `Sitemap: ${site}/sitemap.xml`,
      '',
    ].join('\n')
  }
  return [
    'User-agent: *',
    'Disallow: /',
    '',
    '# Generated from landing/indexation.json (publicLaunch=false).',
    '# Launch: flip publicLaunch true AND remove vercel.json X-Robots-Tag headers.',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n')
}

export function writeRobotsTxt(rootDir: string): void {
  const company = loadCompany(rootDir)
  const indexation = loadIndexation(rootDir)
  writeFileSync(
    resolve(rootDir, 'public/robots.txt'),
    robotsTxtBody(company, indexation.publicLaunch),
    'utf8',
  )
  // Keep public copy of company.json in sync for runtime fetches if any.
  writeFileSync(
    resolve(rootDir, 'public/landing/company.json'),
    readFileSync(resolve(rootDir, 'landing/company.json'), 'utf8'),
  )
  // Generated from landing/indexation.json (single source) — do not commit.
  writeFileSync(
    resolve(rootDir, 'public/landing/indexation.json'),
    readFileSync(resolve(rootDir, 'landing/indexation.json'), 'utf8'),
  )
}

export function landingInjectPlugin(rootDir: string): Plugin {
  const transformHtml = (html: string) => {
    const company = loadCompany(rootDir)
    const indexation = loadIndexation(rootDir)
    const withCompany = injectCompanyHtml(html, company)
    const withSignup = injectSignupCtas(
      withCompany,
      indexation.signupOpen === true,
      company.email,
    )
    return injectRobotsMeta(withSignup, indexation.publicLaunch)
  }

  return {
    name: 'gofio-landing-inject',
    buildStart() {
      writeRobotsTxt(rootDir)
    },
    configureServer() {
      writeRobotsTxt(rootDir)
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return transformHtml(html)
      },
    },
  }
}
