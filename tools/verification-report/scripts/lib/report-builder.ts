import * as fs from "node:fs"
import * as path from "node:path"

import * as fflate from "fflate"
import { z } from "zod"

import type { ApiExchangeArtifact, Artifact, ArtifactStore, Observation } from "./artifacts.ts"
import type { CaseRecord } from "./case-store.ts"
import type { CheckResult, RiskRow, RunRef } from "./types.ts"

export interface ReportMeta {
  commit: string
  timestamp: string
  beWorktree: string
  sandbox: string
}

export interface ReportInput {
  run: RunRef
  cases: CaseRecord[]
  risk: RiskRow[]
  meta: ReportMeta
}

export interface ReportFiles {
  html: string
  zip: string
}

export interface ReportBuilder {
  build(input: ReportInput): Promise<ReportFiles>
}

const DASHBOARD_STYLE = `
body.dashboard {
  --theme-primary: #1d4ed8;
  --theme-secondary: #0f766e;
  --theme-tertiary: #6d28d9;
  margin: 0;
  padding: 0;
  display: block;
  place-items: normal;
  background: #f4f6fa;
  color: #101828;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  line-height: 1.45;
}
.dashboard * { box-sizing: border-box; }
.dashboard a { color: var(--theme-primary); text-underline-offset: 0.18em; }
.dashboard a:focus-visible, .dashboard .download:focus-visible {
  outline: 2px solid var(--theme-primary);
  outline-offset: 3px;
}
.app-shell {
  width: 100%;
  min-height: 100vh;
  min-width: 0;
  display: grid;
  grid-template-columns: 256px minmax(0, 1fr);
  background: #f4f6fa;
}
.sidebar {
  position: relative;
  overflow: hidden;
  padding: 24px 20px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 26px;
  background: #0c1424;
  color: #d8e2f0;
}
.sidebar::after {
  content: "";
  position: absolute;
  width: 280px;
  height: 280px;
  right: -160px;
  top: 40px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(79,124,255,0.45), transparent 68%);
  pointer-events: none;
}
.sidebar > * { position: relative; z-index: 1; min-width: 0; }
.brand { display: flex; align-items: center; gap: 10px; color: #fff; text-decoration: none; }
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--theme-primary), var(--theme-tertiary));
  color: #fff;
  font: 800 11px/1 ui-monospace, monospace;
  letter-spacing: 0.06em;
}
.brand strong { display: block; font-size: 13px; letter-spacing: -0.01em; }
.brand small { display: block; color: #8fa3bf; font-size: 9px; letter-spacing: 0.12em; text-transform: uppercase; }
.side-label {
  margin: 0 0 7px;
  color: #9fb0c7;
  font: 700 9px/1.2 ui-monospace, monospace;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.side-run { margin: 0; color: #fff; font: 600 15px/1.35 ui-monospace, monospace; overflow-wrap: anywhere; }
.side-badge {
  display: inline-block;
  margin-top: 9px;
  padding: 4px 7px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font: 700 9px/1 ui-monospace, monospace;
  letter-spacing: 0.07em;
}
.side-badge.pass { color: #6ce9a6; }
.side-badge.fail { color: #fda29b; }
.side-badge.blocked { color: #fec84b; }
.side-badge.open { color: #b8c4d6; }
.side .tally { margin: 0; display: grid; gap: 1px; }
.side .tally div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid #22314a;
  padding: 5px 0;
  font: 11px/1.4 ui-monospace, monospace;
}
.side .tally dt { color: #c7d2e0; }
.side .tally dd { margin: 0; color: #fff; font-weight: 700; }
.side-meta { margin: 0; color: #b3c2d6; font: 10px/1.55 ui-monospace, monospace; overflow-wrap: anywhere; }
.side-meta b { display: block; color: #fff; font-weight: 600; margin-bottom: 3px; }
.side-foot { margin-top: auto; color: #6f8199; font: 9px/1.55 ui-monospace, monospace; }
.main { min-width: 0; width: 100%; padding: 30px clamp(20px, 3vw, 44px) 40px; }
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding-bottom: 20px;
  border-bottom: 1px solid #e3e8ef;
}
.verdict-hero { display: flex; align-items: center; gap: 13px; min-width: 0; }
.verdict-hero-mark { width: 12px; height: 12px; border-radius: 50%; background: #667085; flex: none; }
.verdict-hero-title {
  margin: 0;
  color: #475467;
  font: 700 clamp(2rem, 4vw, 3rem)/0.95 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: -0.05em;
  overflow-wrap: anywhere;
}
.verdict-hero.pass .verdict-hero-mark { background: #067647; }
.verdict-hero.pass .verdict-hero-title { color: #067647; }
.verdict-hero.fail .verdict-hero-mark { background: #b42318; }
.verdict-hero.fail .verdict-hero-title { color: #b42318; }
.verdict-hero.blocked .verdict-hero-mark { background: #b54708; }
.verdict-hero.blocked .verdict-hero-title { color: #b54708; }
.verdict-hero.incomplete .verdict-hero-mark { background: #667085; }
.verdict-hero.incomplete .verdict-hero-title { color: #475467; }
.verdict-hero-reason { margin: 4px 0 0; color: #667085; font: 12px/1.4 ui-monospace, monospace; }
.run-identity { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; min-width: 0; }
.run-label { color: #667085; font: 700 11px/1.2 ui-monospace, monospace; letter-spacing: 0.12em; text-transform: uppercase; }
.run-id { padding: 4px 7px; border: 1px solid #e4e7ec; border-radius: 6px; background: #f8fafc; color: #344054; font: 600 12px/1.3 ui-monospace, monospace; overflow-wrap: anywhere; }
.top-count { color: #667085; font: 12px/1.3 ui-monospace, monospace; }
.verdict {
  display: inline-block;
  padding: 5px 9px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font: 700 10px/1 ui-monospace, monospace;
  letter-spacing: 0.07em;
  white-space: nowrap;
}
.verdict.pass { color: #067647; background: #ecfdf3; border-color: #abefc6; }
.verdict.fail { color: #b42318; background: #fef3f2; border-color: #fecdca; }
.verdict.blocked { color: #b54708; background: #fffaeb; border-color: #fedf89; }
.verdict.not-run, .verdict.open { color: #475467; background: #f2f4f7; border-color: #d0d5dd; }
.run-meta { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 12px 0 0; color: #667085; font: 12px/1.5 ui-monospace, monospace; }
.run-meta div { display: flex; gap: 5px; min-width: 0; }
.run-meta dt { color: #667085; }
.run-meta dd { margin: 0; color: #344054; overflow-wrap: anywhere; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 22px 0 12px; }
.stat {
  padding: 14px 15px;
  border: 1px solid #e4e7ec;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}
.stat-label { margin: 0; color: #667085; font: 700 9px/1.2 ui-monospace, monospace; letter-spacing: 0.12em; text-transform: uppercase; }
.stat-value { margin: 6px 0 0; color: #101828; font: 650 28px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
.stat.pass .stat-value { color: #067647; }
.stat.fail .stat-value { color: #b42318; }
.stat.blocked .stat-value { color: #b54708; }
.stat.open .stat-value { color: #475467; }
.distribution {
  margin-bottom: 22px;
  padding: 14px 15px;
  border: 1px solid #e4e7ec;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}
.dist-head { display: flex; justify-content: space-between; gap: 14px; color: #475467; font: 700 10px/1.3 ui-monospace, monospace; letter-spacing: 0.08em; text-transform: uppercase; }
.bar { display: flex; height: 8px; margin: 10px 0 8px; overflow: hidden; border-radius: 999px; background: #eef2f6; }
.bar span { display: block; height: 100%; }
.bar .pass { background: #12b76a; }
.bar .fail { background: #f04438; }
.bar .blocked { background: #f79009; }
.bar .open { background: #98a2b3; }
.legend { display: flex; flex-wrap: wrap; gap: 8px 15px; margin: 0; padding: 0; list-style: none; color: #667085; font: 10px/1.4 ui-monospace, monospace; }
.legend span { display: inline-block; width: 7px; height: 7px; margin-right: 4px; border-radius: 50%; vertical-align: 1px; }
.legend .pass { background: #12b76a; }
.legend .fail { background: #f04438; }
.legend .blocked { background: #f79009; }
.legend .open { background: #98a2b3; }
.panel {
  margin-top: 18px;
  overflow: visible;
  border: 1px solid #e4e7ec;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}
.panel-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid #eef2f6;
}
.panel-head h2 { margin: 0; color: #101828; font: 650 18px/1.2 ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.02em; }
.panel-head span { color: #667085; font: 12px/1.3 ui-monospace, monospace; }
.case-hue {
  --case-accent: var(--theme-primary);
  --case-ink: #1e3a8a;
  --case-tint: #e0e7ff;
  --case-line: #a5b4fc;
}
.cases-layout { display: grid; grid-template-columns: 216px minmax(0, 1fr); align-items: start; }
.cases { display: grid; gap: 14px; padding: 16px 20px 20px; min-width: 0; }
.run-case {
  padding: 0;
  border: 1px solid #e4e7ec;
  border-radius: 12px;
  background: #fff;
  overflow: hidden;
}
.run-case-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px 16px;
  padding: 14px 20px 16px 18px;
  border-bottom: 1px solid #eef2f6;
  background: #fff;
}
.case-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.case-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--case-accent); flex: none; }
.case-id {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--case-accent);
  color: #fff;
  font: 700 12px/1.3 ui-monospace, monospace;
  letter-spacing: 0.03em;
  overflow-wrap: anywhere;
}
.case-layer { color: #667085; font: 700 11px/1.3 ui-monospace, monospace; letter-spacing: 0.12em; text-transform: uppercase; }
.case-title { grid-column: 1 / -1; margin: 0; color: #101828; font: 650 20px/1.25 ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.025em; max-width: 64ch; }
.case-sub { margin: 5px 0 0; color: #667085; font-size: 12px; }
.run-case .case-body { margin: 0; padding: 16px 20px; }
.run-case .case-evidence { margin: 0 20px 18px; }
.run-case .case-empty { margin: 0 20px 18px; }
.case-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(230px, 0.7fr); gap: 18px; margin-top: 14px; }
.facts { display: grid; gap: 7px; margin: 0; }
.facts div { display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: 10px; font-size: 13px; }
.facts dt { color: #667085; font-family: ui-monospace, monospace; }
.facts dd { margin: 0; color: #344054; overflow-wrap: anywhere; }
.mini-label { margin: 0 0 2px; color: #667085; font: 700 11px/1.2 ui-monospace, monospace; letter-spacing: 0.1em; text-transform: uppercase; }
.case-body .checks { display: flex; flex-wrap: wrap; gap: 5px 14px; margin: 10px 0 0; padding: 0; list-style: none; color: #344054; font: 12px/1.4 ui-monospace, monospace; }
.case-body .check-pass strong { color: #067647; }
.case-body .check-fail strong { color: #b42318; }
.case-body .check-unknown strong { color: #b54708; }
.run-evidence { display: grid; gap: 8px; margin-top: 14px; }
.artifact { padding: 12px 0; border-top: 1px solid #eef2f6; min-width: 0; }
.artifact h4 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 7px; margin: 0 0 6px; color: #344054; font: 700 11px/1.2 ui-monospace, monospace; letter-spacing: 0.1em; text-transform: uppercase; }
.artifact-kind { color: #667085; font-weight: 500; letter-spacing: 0.04em; }
.artifact-note { margin: 0 0 6px; color: #667085; font: 12px/1.45 ui-monospace, monospace; }
.artifact img, .artifact video { display: block; width: 100%; max-width: 760px; max-height: 420px; border: 1px solid #e4e7ec; border-radius: 8px; background: #101828; object-fit: contain; }
.artifact video { aspect-ratio: 16 / 9; }
.observations summary, .violation summary {
  color: #667085;
  cursor: pointer;
  font: 10px/1.45 ui-monospace, monospace;
}
.observations summary:focus-visible, .violation summary:focus-visible { outline: 2px solid var(--theme-primary); outline-offset: 3px; }
.download { display: inline-block; padding: 5px 9px; border: 1px solid #d0d5dd; border-radius: 7px; background: #fff; color: #344054; font: 12px/1.25 ui-monospace, monospace; text-decoration: none; box-shadow: 0 1px 1px rgba(16,24,40,0.04); }
.download:hover { border-color: #98a2b3; color: #101828; }
.json { max-height: 420px; margin: 0; overflow: auto; padding: 10px; border: 1px solid #e4e7ec; border-radius: 7px; background: #f8fafc; color: #344054; white-space: pre-wrap; overflow-wrap: anywhere; font: 12px/1.45 ui-monospace, monospace; }
.exchange-head { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 10px; margin: 0 0 6px; color: #475467; font: 12px/1.4 ui-monospace, monospace; }
.http-status { display: inline-block; padding: 3px 5px; border: 1px solid currentColor; border-radius: 5px; font: 700 10px/1 ui-monospace, monospace; }
.http-2 { color: #067647; }
.http-3 { color: #b54708; }
.http-4, .http-5 { color: #b42318; }
.exchange-title { color: #101828; font-weight: 700; }
.a11y { margin-top: 6px; }
.violation { margin-top: 8px; padding-left: 9px; border-left: 2px solid #d0d5dd; }
.violation.impact-critical, .violation.impact-serious { border-left-color: #f04438; }
.violation.impact-moderate { border-left-color: #f79009; }
.violation-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 7px; }
.violation-head strong { font: 700 11px/1.3 ui-monospace, monospace; }
.impact { display: inline-block; padding: 2px 5px; border: 1px solid currentColor; border-radius: 4px; color: #b54708; font: 700 9px/1 ui-monospace, monospace; letter-spacing: 0.05em; text-transform: uppercase; }
.impact-critical, .impact-serious { color: #b42318; }
.impact-moderate { color: #b54708; }
.impact-minor { color: #667085; }
.violation p { margin: 4px 0 0; color: #667085; font-size: 10px; line-height: 1.45; }
.node { margin-top: 6px; padding: 7px 0; border-top: 1px solid #e4e7ec; }
.node code { font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
.node pre { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 10px/1.45 ui-monospace, monospace; }
.db-scroll { overflow-x: auto; }
.db-table { min-width: 100%; border-collapse: collapse; font: 10px/1.45 ui-monospace, monospace; }
.db-table th, .db-table td { padding: 6px 9px 6px 0; border-bottom: 1px solid #e4e7ec; text-align: left; vertical-align: top; white-space: nowrap; }
.db-table th { color: #667085; letter-spacing: 0.06em; text-transform: uppercase; }
.artifact-error { color: #b42318; font: 10px/1.45 ui-monospace, monospace; }
.muted { color: #667085; }
.observations { margin-top: 12px; padding-left: 10px; border-left: 2px solid #f79009; color: #667085; font-size: 10px; line-height: 1.5; }
.observations summary { color: #b54708; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.observations summary span { color: #667085; font-weight: 400; }
.observations ul { margin: 5px 0 0; padding-left: 16px; }
.observations li { margin: 2px 0; }
.observations code { color: #344054; font-family: ui-monospace, monospace; }
.risk-scroll { overflow-x: auto; padding: 0 20px 18px; }
.risk-table { width: 100%; border-collapse: collapse; font: 10px/1.45 ui-monospace, monospace; }
.risk-table th, .risk-table td { padding: 8px 12px 8px 0; border-bottom: 1px solid #eef2f6; text-align: left; vertical-align: top; white-space: nowrap; }
.risk-table th { color: #667085; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.risk-table td { color: #344054; }
.foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 20px; margin-top: 20px; color: #667085; font: 12px/1.4 ui-monospace, monospace; }
.cases { border-top: 0; margin-top: 0; }
.case-index {
  position: sticky;
  top: 80px;
  z-index: 15;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 12px;
  border-right: 1px solid #eef2f6;
  background: #fcfcfd;
}
.case-index-links { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.case-index a {
  display: flex;
  flex: none;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 8px;
  border-radius: 7px;
  color: #475467;
  font: 600 12px/1.2 ui-monospace, monospace;
  text-decoration: none;
  white-space: nowrap;
}
.case-index a:hover { background: #f2f4f7; color: #101828; }
.case-index a.is-active { background: var(--case-tint); color: #101828; }
.case-index .dot { width: 6px; height: 6px; border-radius: 50%; background: #98a2b3; flex: none; }
.case-index .pass .dot { background: #12b76a; }
.case-index .fail .dot { background: #f04438; }
.case-index .blocked .dot { background: #f79009; }
.case-index .not-run .dot { background: #98a2b3; }
.case-index strong { margin-left: auto; color: #667085; font-weight: 500; letter-spacing: 0.04em; white-space: nowrap; }
.case-index-pos { color: #667085; font: 11px/1.2 ui-monospace, monospace; padding: 0 8px; }
.case-evidence { margin-top: 14px; border-top: 1px solid #eef2f6; }
.case-evidence summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 12px;
  color: #344054;
  cursor: pointer;
  font: 700 12px/1.3 ui-monospace, monospace;
  letter-spacing: 0.08em;
  list-style: none;
  text-transform: uppercase;
}
.case-evidence summary::-webkit-details-marker { display: none; }
.case-evidence summary::after {
  content: "";
  width: 7px;
  height: 7px;
  margin-top: -3px;
  border-right: 2px solid #667085;
  border-bottom: 2px solid #667085;
  transform: rotate(45deg);
  transition: transform 150ms ease;
  flex: none;
}
.case-evidence[open] summary::after { margin-top: 3px; transform: rotate(225deg); }
.case-evidence summary span { color: #667085; font-weight: 400; letter-spacing: 0; text-transform: none; }
.case-evidence[open] summary { border-bottom: 1px solid #eef2f6; }
.case-evidence > .evidence { padding: 0 12px 12px; margin-top: 8px; }
.case-evidence > .observations { margin: 8px 12px 12px; }
.proof-link { color: #1d4ed8; font: 700 11px/1.3 ui-monospace, monospace; }
.case-empty { margin: 14px 0 0; color: #667085; font-size: 13px; }
.run-case { scroll-margin-top: 96px; }
@media (forced-colors: active) {
  .case-id, .run-case-head { border: 1px solid CanvasText; }
}
.panel .empty { margin: 0; padding: 18px 20px; border: 0; color: #667085; font-size: 14px; }
.app-shell { display: block; }
.appbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-height: 64px;
  padding: 0 clamp(20px, 4vw, 44px);
  border-bottom: 1px solid #e4e7ec;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
}
.appbar .brand { color: #101828; }
.appbar .brand small { color: #667085; }
.appbar-note { color: #667085; font: 12px/1.4 ui-monospace, monospace; }
.main { width: 100%; max-width: 1440px; margin: 0 auto; }
.dashboard { font-size: 16px; }
.side-label { font-size: 11px; }
.brand strong { font-size: 15px; }
.brand small { font-size: 10px; }
.side-run { font-size: 17px; }
.side-badge { font-size: 10px; }
.side .tally div { font-size: 13px; }
.side-meta { font-size: 12px; }
.side-foot { font-size: 10px; }
.verdict { font-size: 12px; padding: 6px 10px; }
.top-count { font-size: 13px; }
.run-meta { font-size: 12px; }
.stat-label { font-size: 11px; }
.stat-value { font-size: 34px; }
.dist-head { font-size: 11px; }
.legend { font-size: 12px; }
.panel-head h2 { font-size: 18px; }
.panel-head span { font-size: 12px; }
.case-id { font-size: 12px; }
.case-layer { font-size: 11px; }
.case-title { font-size: 21px; }
.case-sub { font-size: 14px; }
.facts div { font-size: 13px; }
.mini-label { font-size: 11px; }
.case-body .checks { font-size: 12px; }
.artifact h4 { font-size: 11px; }
.artifact-note { font-size: 12px; }
.download { font-size: 12px; }
.json { font-size: 12px; }
.exchange-head { font-size: 12px; }
.http-status { font-size: 12px; }
.violation-head strong { font-size: 13px; }
.impact { font-size: 11px; }
.violation p { font-size: 12px; }
.node code, .node pre { font-size: 12px; }
.db-table { font-size: 12px; }
.observations { font-size: 12px; }
.observations summary { font-size: 12px; }
.risk-table { font-size: 12px; }
.foot { font-size: 12px; }
@media (max-width: 1000px) {
  .app-shell { grid-template-columns: 220px minmax(0, 1fr); }
  .case-body { grid-template-columns: 1fr; }
}
@media (max-width: 760px) {
  .app-shell { display: flex; flex-direction: column; }
  .run-case { scroll-margin-top: 136px; }
  .cases-layout { display: block; }
  .case-index { position: sticky; top: 64px; flex-direction: row; align-items: center; padding: 0 12px; border-right: 0; border-bottom: 1px solid #e4e7ec; }
  .case-index-links { flex-direction: row; flex: 1; overflow-x: auto; scrollbar-width: none; }
  .case-index-links::-webkit-scrollbar { display: none; }
  .case-index a { width: auto; padding: 14px 8px; }
  .case-index strong, .case-index-pos { display: none; }
  .sidebar { padding: 18px 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px 20px; }
  .sidebar .brand, .sidebar .side-foot { grid-column: 1 / -1; }
  .main { padding: 22px 16px 30px; }
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .topbar { align-items: flex-start; }
}
@media (max-width: 460px) {
  .cases { padding: 12px; gap: 12px; }
  .run-case-head { padding: 12px 14px 14px 12px; }
  .run-case .case-body { padding: 14px; }
  .run-case .case-evidence, .run-case .case-empty { margin: 0 14px 14px; }
  .case-title { font-size: 19px; }
  .facts div { grid-template-columns: 1fr; gap: 2px; }
}
@media (max-width: 360px) {
  .sidebar { grid-template-columns: 1fr; }
}
@media print {
  body.dashboard { background: #fff; }
  .app-shell { display: block; }
  .sidebar { color: #111; background: #fff; border-bottom: 1px solid #ddd; }
  .sidebar::after { display: none; }
  .sidebar .tally dt, .side-meta, .side-foot { color: #555; }
  .panel, .stat, .distribution { box-shadow: none; }
}
`.trim()

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function renderMeta(meta: ReportMeta): string {
  const rows: [string, string][] = [
    ["commit", meta.commit],
    ["timestamp", meta.timestamp],
    ["worktree", meta.beWorktree],
    ["sandbox", meta.sandbox],
  ]
  return `<dl class="run-meta">${rows
    .map(
      ([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`,
    )
    .join("")}</dl>`
}

function statusOf(c: CaseRecord): string {
  return c.state === "recorded" ? c.status : "NOT RUN"
}

function statusClass(status: string): string {
  return status.toLowerCase().replace(/\s+/g, "-")
}

function countStatuses(cases: CaseRecord[]): Record<string, number> {
  const counts: Record<string, number> = { PASS: 0, FAIL: 0, BLOCKED: 0, "NOT RUN": 0 }
  for (const c of cases) {
    const status = statusOf(c)
    counts[status] = (counts[status] ?? 0) + 1
  }
  return counts
}

function overallStatus(counts: Record<string, number>): string {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  if (total === 0) {
    return "INCOMPLETE"
  }
  if ((counts.FAIL ?? 0) > 0) {
    return "FAIL"
  }
  if ((counts.BLOCKED ?? 0) > 0) {
    return "BLOCKED"
  }
  if ((counts["NOT RUN"] ?? 0) > 0) {
    return "INCOMPLETE"
  }
  return "PASS"
}

function overallReason(cases: CaseRecord[]): string {
  if (cases.length === 0) {
    return "No cases were recorded."
  }
  const collect = (status: string): string[] =>
    cases.filter((c) => statusOf(c) === status).map((c) => c.definition.id)
  const failed = collect("FAIL")
  if (failed.length > 0) {
    return `${failed.length} failed · ${failed.join(", ")}`
  }
  const blocked = collect("BLOCKED")
  if (blocked.length > 0) {
    return `${blocked.length} blocked · ${blocked.join(", ")}`
  }
  const notRun = collect("NOT RUN")
  if (notRun.length > 0) {
    return `${notRun.length} case${notRun.length === 1 ? "" : "s"} not run · ${notRun.join(", ")}`
  }
  return "All cases passed."
}

function renderDistribution(counts: Record<string, number>): string {
  const rows: [string, string, string][] = [
    ["pass", "Passed", "PASS"],
    ["fail", "Failed", "FAIL"],
    ["blocked", "Blocked", "BLOCKED"],
    ["open", "Not run", "NOT RUN"],
  ]
  const total = rows.reduce((sum, [, , key]) => sum + (counts[key] ?? 0), 0)
  const segments = rows
    .filter(([, , key]) => (counts[key] ?? 0) > 0)
    .map(([tone, , key]) => {
      const width = total === 0 ? 0 : ((counts[key] ?? 0) / total) * 100
      return `<span class="${tone}" style="width:${width.toFixed(2)}%"></span>`
    })
    .join("")
  const legend = rows
    .map(
      ([tone, label, key]) => `<li><span class="${tone}"></span>${label} ${counts[key] ?? 0}</li>`,
    )
    .join("")
  return `<div class="distribution"><div class="dist-head"><span>Status distribution</span><span>${total} cases</span></div><div class="bar">${segments}</div><ul class="legend">${legend}</ul></div>`
}

function fileMime(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case ".png":
      return "image/png"
    case ".jpg":
    case ".jpeg":
      return "image/jpeg"
    case ".webm":
      return "video/webm"
    case ".mp4":
      return "video/mp4"
    case ".zip":
      return "application/zip"
    case ".json":
      return "application/json"
    case ".html":
      return "text/html"
    default:
      return "text/plain"
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function readArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): Buffer | null {
  try {
    return fs.readFileSync(artifacts.resolveFile(caseId, artifact.file))
  } catch {
    return null
  }
}

function readArtifactText(
  caseId: string,
  artifact: Artifact,
  artifacts: ArtifactStore,
): string | null {
  try {
    return fs.readFileSync(artifacts.resolveFile(caseId, artifact.file), "utf8")
  } catch {
    return null
  }
}

function artifactFailure(label: string, message: string): string {
  return `<section class="artifact"><h4>${escapeHtml(label)}</h4><p class="artifact-error">${escapeHtml(message)}</p></section>`
}

function renderDownload(label: string, file: string, bytes: Buffer, mime: string): string {
  return `<a class="download" download="${escapeHtml(file)}" href="data:${escapeHtml(mime)};base64,${bytes.toString("base64")}">Download ${escapeHtml(label)} (${formatBytes(bytes.length)})</a>`
}

function renderJsonArtifact(
  caseId: string,
  artifact: Artifact,
  artifacts: ArtifactStore,
  note?: string,
): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "Artifact could not be read.")
  }
  let body = raw
  try {
    body = JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    body = raw
  }
  const noteHtml = note === undefined ? "" : `<p class="artifact-note">${escapeHtml(note)}</p>`
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4>${noteHtml}<pre class="json">${escapeHtml(body)}</pre></section>`
}

const apiExchangeSchema = z.object({
  request: z.object({
    method: z.string(),
    path: z.string(),
    body: z.unknown().optional(),
  }),
  response: z.object({
    status: z.number(),
    headers: z.record(z.string(), z.string()).optional(),
    body: z.unknown().optional(),
  }),
})

function contentTypeOf(headers: Record<string, string> | undefined): string | null {
  if (headers === undefined) {
    return null
  }
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === "content-type") {
      return value
    }
  }
  return null
}

function renderApiExchange(
  caseId: string,
  artifact: ApiExchangeArtifact,
  artifacts: ArtifactStore,
): string {
  const heading = `<h4>${escapeHtml(artifact.label)}<span class="artifact-kind">API</span></h4>`
  const failure = (message: string): string =>
    `<section class="artifact">${heading}<p class="artifact-error">${escapeHtml(message)}</p></section>`

  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return failure("Exchange could not be read.")
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return failure(`Malformed exchange JSON: ${reason}`)
  }

  const result = apiExchangeSchema.safeParse(parsed)
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => {
        const location = issue.path.length === 0 ? "(root)" : issue.path.map(String).join(".")
        return `${location}: ${issue.message}`
      })
      .join("; ")
    return failure(`Unexpected exchange shape: ${issues}`)
  }

  const exchange = result.data
  const status = exchange.response.status
  const statusBand = `http-${Math.trunc(status / 100)}`
  const contentType = contentTypeOf(exchange.response.headers)
  const contentTypeHtml =
    contentType === null ? "" : `<span class="artifact-note">${escapeHtml(contentType)}</span>`
  const pretty = JSON.stringify(exchange, null, 2)
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">API</span></h4><div class="exchange-head"><span class="http-status ${statusBand}">${escapeHtml(String(status))}</span><span class="exchange-title">${escapeHtml(exchange.request.method)} ${escapeHtml(exchange.request.path)}</span>${contentTypeHtml}</div><details open><summary>Full request and response</summary><pre class="json">${escapeHtml(pretty)}</pre></details></section>`
}

function renderA11yNode(node: unknown): string {
  const record = asRecord(node)
  if (record === null) {
    return ""
  }
  const targets = asArray(record.target)
    .map((target) => textOf(target))
    .filter((target): target is string => target !== null)
  const html = textOf(record.html)
  const failure = textOf(record.failureSummary)
  return `<div class="node">${targets.length > 0 ? `<code>${targets.map(escapeHtml).join(", ")}</code>` : ""}${html === null ? "" : `<pre>${escapeHtml(html)}</pre>`}${failure === null ? "" : `<pre>${escapeHtml(failure)}</pre>`}</div>`
}

function renderA11yViolation(violation: unknown): string {
  const record = asRecord(violation)
  if (record === null) {
    return ""
  }
  const id = textOf(record.id) ?? "unknown"
  const impact = textOf(record.impact) ?? "unknown"
  const impactClass = ["critical", "serious", "moderate", "minor"].includes(impact)
    ? impact
    : "unknown"
  const help = textOf(record.help) ?? textOf(record.description) ?? ""
  const helpUrl = textOf(record.helpUrl)
  const nodes = asArray(record.nodes)
  const nodeHtml = nodes.map(renderA11yNode).join("")
  return `<article class="violation impact-${impactClass}"><div class="violation-head"><span class="impact impact-${impactClass}">${escapeHtml(impact)}</span><strong>${escapeHtml(id)}</strong></div><p>${escapeHtml(help)}</p>${helpUrl === null ? "" : `<p><a href="${escapeHtml(helpUrl)}">${escapeHtml(helpUrl)}</a></p>`}${nodes.length === 0 ? "" : `<details><summary>${nodes.length} node${nodes.length === 1 ? "" : "s"}</summary>${nodeHtml}</details>`}</article>`
}

function renderA11yArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "A11y audit could not be read.")
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return artifactFailure(artifact.label, `Malformed a11y JSON: ${reason}`)
  }
  const root = asRecord(parsed)
  if (root === null) {
    return artifactFailure(artifact.label, "Unexpected a11y shape.")
  }
  const violations = asArray(root.violations)
  const engine = asRecord(root.testEngine)
  const engineName = engine === null ? "axe" : (textOf(engine.name) ?? "axe")
  const engineVersion = engine === null ? "" : (textOf(engine.version) ?? "")
  const url = textOf(root.url)
  const timestamp = textOf(root.timestamp)
  const meta = [url, `${engineName} ${engineVersion}`.trim(), timestamp].filter(
    (part): part is string => part !== null && part.length > 0,
  )
  return `<section class="artifact a11y"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">A11Y · ${violations.length} violation${violations.length === 1 ? "" : "s"}</span></h4>${meta.length === 0 ? "" : `<p class="artifact-note">${meta.map(escapeHtml).join(" · ")}</p>`}${violations.length === 0 ? `<p class="muted">No violations recorded.</p>` : violations.map(renderA11yViolation).join("")}</section>`
}

function renderDbRows(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "Query result could not be read.")
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">DB rows</span></h4><pre class="json">${escapeHtml(raw)}</pre></section>`
  }
  const root = asRecord(parsed)
  const candidate = Array.isArray(parsed) ? parsed : root === null ? [] : asArray(root.rows)
  const records = candidate
    .map(asRecord)
    .filter((row): row is Record<string, unknown> => row !== null)
  if (records.length === 0) {
    return renderJsonArtifact(caseId, artifact, artifacts, "No rows returned.")
  }
  const columns = [...new Set(records.flatMap((row) => Object.keys(row)))]
  const head = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")
  const body = records
    .map((row) => {
      const cells = columns
        .map((column) => {
          const value = row[column]
          const text =
            typeof value === "string"
              ? value
              : value === undefined || value === null
                ? ""
                : JSON.stringify(value)
          return `<td>${escapeHtml(text)}</td>`
        })
        .join("")
      return `<tr>${cells}</tr>`
    })
    .join("")
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">Rows · ${records.length}</span></h4><div class="db-scroll"><table class="db-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></section>`
}

function renderArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  switch (artifact.kind) {
    case "screenshot": {
      const bytes = readArtifact(caseId, artifact, artifacts)
      if (bytes === null) {
        return artifactFailure(artifact.label, "Screenshot could not be read.")
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">Image</span></h4><img src="data:${escapeHtml(artifact.mime)};base64,${bytes.toString("base64")}" alt="${escapeHtml(artifact.label)}"></section>`
    }
    case "video": {
      const status = artifact.review?.status ?? "not-reviewed"
      const statusLabel =
        status === "not-reviewed"
          ? "Not reviewed"
          : status === "inconclusive"
            ? "Inconclusive"
            : "Reviewed"
      const notes = artifact.review?.notes
      const review = `<p class="artifact-note">Video review: ${statusLabel}</p>${notes ? `<p class="artifact-note">Review notes: ${escapeHtml(notes)}</p>` : ""}`
      const bytes = readArtifact(caseId, artifact, artifacts)
      const media =
        bytes === null
          ? `<p class="artifact-error">Video could not be read.</p>`
          : `<video controls preload="none" src="data:${fileMime(artifact.file)};base64,${bytes.toString("base64")}"></video>`
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">Media</span></h4>${review}${media}</section>`
    }
    case "trace": {
      const bytes = readArtifact(caseId, artifact, artifacts)
      if (bytes === null) {
        return artifactFailure(artifact.label, "Trace could not be read.")
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">Archive</span></h4><p class="artifact-note">The trace archive is embedded in this report; download it only if you need the Playwright viewer.</p>${renderDownload(artifact.label, artifact.file, bytes, "application/zip")}</section>`
    }
    case "api-exchange":
      return renderApiExchange(caseId, artifact, artifacts)
    case "db-rows":
      return renderDbRows(caseId, artifact, artifacts)
    case "a11y":
      return renderA11yArtifact(caseId, artifact, artifacts)
    case "contract":
      return renderJsonArtifact(caseId, artifact, artifacts, `Schema: ${artifact.schema}`)
    case "diagnostics":
      return renderJsonArtifact(caseId, artifact, artifacts)
    case "aria":
    case "text":
    case "file": {
      if (
        artifact.kind === "file" &&
        ["image/png", "image/jpeg"].includes(fileMime(artifact.file))
      ) {
        const bytes = readArtifact(caseId, artifact, artifacts)
        if (bytes === null) {
          return artifactFailure(artifact.label, "Image could not be read.")
        }
        return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">Image</span></h4><img src="data:${fileMime(artifact.file)};base64,${bytes.toString("base64")}" alt="${escapeHtml(artifact.label)}"></section>`
      }
      const raw = readArtifactText(caseId, artifact, artifacts)
      if (raw === null) {
        const bytes = readArtifact(caseId, artifact, artifacts)
        return bytes === null
          ? artifactFailure(artifact.label, "Artifact could not be read.")
          : `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4>${renderDownload(artifact.label, artifact.file, bytes, fileMime(artifact.file))}</section>`
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4><pre class="json">${escapeHtml(raw)}</pre></section>`
    }
  }
}

function renderArtifactDetails(caseId: string, artifacts: ArtifactStore): string {
  const details = artifacts
    .read(caseId)
    .artifacts.map((artifact) => renderArtifact(caseId, artifact, artifacts))
    .join("")
  return details.length === 0 ? "" : `<div class="evidence">${details}</div>`
}

function renderChecks(checks: CheckResult[]): string {
  if (checks.length === 0) {
    return ""
  }
  const items = checks
    .map((check) => {
      const outcome = check.ok === true ? "pass" : check.ok === false ? "fail" : "unknown"
      const checkPath = check.path === undefined ? "" : ` <code>${escapeHtml(check.path)}</code>`
      const detail = check.detail === undefined ? "" : `: ${escapeHtml(check.detail)}`
      return `<li class="check-${outcome}"><strong>${escapeHtml(outcome)}</strong> ${escapeHtml(check.name)}${checkPath}${detail}</li>`
    })
    .join("")
  return `<ul class="checks">${items}</ul>`
}

function renderObservation(observation: Observation): string {
  switch (observation.kind) {
    case "console":
    case "pageerror":
    case "requestfailed": {
      return `<li><strong>${escapeHtml(observation.severity)}</strong> ${escapeHtml(observation.kind)}: ${escapeHtml(observation.message)}</li>`
    }
    case "http": {
      return `<li><strong>${escapeHtml(observation.severity)}</strong> http ${escapeHtml(String(observation.status))}: ${escapeHtml(observation.url)}</li>`
    }
    case "a11y": {
      const impact = observation.impact === null ? "unknown" : observation.impact
      const targets =
        observation.target.length === 0
          ? "(no target)"
          : observation.target.map((target) => `<code>${escapeHtml(target)}</code>`).join(", ")
      return `<li><strong>${escapeHtml(impact)}</strong> a11y ${escapeHtml(observation.ruleId)}: ${targets} <a href="${escapeHtml(observation.helpUrl)}">${escapeHtml(observation.helpUrl)}</a></li>`
    }
    case "contract": {
      return `<li><strong>contract</strong> ${escapeHtml(observation.path)}: ${escapeHtml(observation.message)}</li>`
    }
    case "browser-step": {
      const outcome = observation.ok ? "pass" : "fail"
      const target =
        observation.target === undefined ? "" : ` · target ${escapeHtml(observation.target)}`
      return `<li><strong>${outcome}</strong> browser step ${escapeHtml(observation.action)}: ${escapeHtml(observation.detail)} <span>(batch ${escapeHtml(observation.batchId)} · index ${observation.index}${target})</span></li>`
    }
    case "browser-fault": {
      const metadata = [observation.method, observation.url, observation.mode, observation.status]
        .filter((value) => value !== undefined)
        .map((value) => escapeHtml(String(value)))
        .join(" · ")
      const detail = metadata.length === 0 ? "" : ` · ${metadata}`
      return `<li><strong>${escapeHtml(observation.severity)}</strong> browser fault: ${escapeHtml(observation.message)} <span>(batch ${escapeHtml(observation.batchId)}${detail})</span></li>`
    }
  }
}

function renderObservations(caseId: string, artifacts: ArtifactStore): string {
  const observations = artifacts.read(caseId).observations
  if (observations.length === 0) {
    return ""
  }
  return `<details class="observations"><summary>Observations <span>${observations.length}</span></summary><ul>${observations.map(renderObservation).join("")}</ul></details>`
}

export interface CaseIdentity {
  key: "blue" | "teal" | "indigo" | "sky" | "violet" | "plum"
  accent: string
  ink: string
  tint: string
  line: string
}

// The identity palette is the theme's non-semantic range. Red, amber, and
// green are excluded so a case header cannot be mistaken for a verdict.
const CASE_IDENTITIES: readonly CaseIdentity[] = [
  { key: "blue", accent: "#1d4ed8", ink: "#1e3a8a", tint: "#e0e7ff", line: "#a5b4fc" },
  { key: "teal", accent: "#0f766e", ink: "#134e4a", tint: "#ccfbf1", line: "#5eead4" },
  { key: "violet", accent: "#6d28d9", ink: "#4c1d95", tint: "#ede9fe", line: "#c4b5fd" },
  { key: "sky", accent: "#0369a1", ink: "#0c4a6e", tint: "#e0f2fe", line: "#7dd3fc" },
  { key: "plum", accent: "#a21caf", ink: "#701a75", tint: "#fae8ff", line: "#f0abfc" },
  { key: "indigo", accent: "#4338ca", ink: "#312e81", tint: "#e0e7ff", line: "#c7d2fe" },
]

/**
 * Stable per-case identity colour. A hash picks a slot in the theme's
 * non-semantic palette; the report resolves collisions across the visible
 * cases so adjacent tests cannot share a header colour.
 */
export function caseIdentity(caseId: string): CaseIdentity {
  let hash = 0x811c9dc5
  for (let index = 0; index < caseId.length; index++) {
    hash ^= caseId.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  const identity = CASE_IDENTITIES[(hash >>> 0) % CASE_IDENTITIES.length]
  if (identity === undefined) {
    throw new Error("Case identity palette is empty")
  }
  return identity
}

function caseIdentityAttrs(identity: CaseIdentity): string {
  return `style="--case-accent:${identity.accent};--case-ink:${identity.ink};--case-tint:${identity.tint};--case-line:${identity.line}" data-case-color="${identity.key}"`
}

function assignCaseIdentities(caseIds: string[]): Map<string, CaseIdentity> {
  const assigned = new Map<string, CaseIdentity>()
  if (caseIds.length === 0) {
    return assigned
  }
  const seeded = caseIdentity(caseIds.join("|"))
  const offset = CASE_IDENTITIES.findIndex((identity) => identity.key === seeded.key)
  for (const [index, caseId] of caseIds.entries()) {
    const identity = CASE_IDENTITIES[(offset + index) % CASE_IDENTITIES.length]
    if (identity !== undefined) {
      assigned.set(caseId, identity)
    }
  }
  return assigned
}

function renderCaseIndex(cases: CaseRecord[], identities: Map<string, CaseIdentity>): string {
  if (cases.length === 0) {
    return ""
  }
  const links = cases
    .map((c) => {
      const status = statusOf(c)
      const identity = identities.get(c.definition.id) ?? caseIdentity(c.definition.id)
      return `<a class="case-hue ${statusClass(status)}" ${caseIdentityAttrs(identity)} href="#case-${escapeHtml(c.definition.id)}"><span class="dot"></span>${escapeHtml(c.definition.id)}<strong>${escapeHtml(status)}</strong></a>`
    })
    .join("")
  return `<nav class="case-index" aria-label="Cases"><div class="case-index-links">${links}</div><span class="case-index-pos">${cases.length} cases</span></nav>`
}

function renderCaseEvidence(caseId: string, artifacts: ArtifactStore): string {
  const manifest = artifacts.read(caseId)
  const artifactCount = manifest.artifacts.length
  const observationCount = manifest.observations.length
  if (artifactCount === 0 && observationCount === 0) {
    return `<p class="case-empty" id="evidence-${escapeHtml(caseId)}">No evidence attached.</p>`
  }
  const artifactMark = `${artifactCount} artifact${artifactCount === 1 ? "" : "s"}`
  const observationMark = `${observationCount} observation${observationCount === 1 ? "" : "s"}`
  const observationNote = observationCount === 0 ? "" : " · none affect status"
  return `<details class="case-evidence" id="evidence-${escapeHtml(caseId)}" open><summary>Evidence <span>${artifactMark} · ${observationMark}${observationNote}</span></summary>${renderArtifactDetails(caseId, artifacts)}${renderObservations(caseId, artifacts)}</details>`
}

function renderCases(cases: CaseRecord[], artifacts: ArtifactStore): string {
  if (cases.length === 0) {
    return `<p class="empty">No cases were recorded for this run.</p>`
  }
  const identities = assignCaseIdentities(cases.map((c) => c.definition.id))
  const entries = cases
    .map((c) => {
      const status = statusOf(c)
      const identity = identities.get(c.definition.id) ?? caseIdentity(c.definition.id)
      const checkList = c.state === "recorded" ? renderChecks(c.checks) : ""
      return `<article class="run-case case-hue" ${caseIdentityAttrs(identity)} id="case-${escapeHtml(c.definition.id)}">
<header class="run-case-head"><div class="case-meta"><span class="case-dot" aria-hidden="true"></span><span class="case-id">${escapeHtml(c.definition.id)}</span><span class="case-layer">${escapeHtml(c.definition.layer)}</span></div><span class="verdict ${statusClass(status)}">${escapeHtml(status)}</span><h3 class="case-title">${escapeHtml(c.definition.expected)}</h3></header>
<div class="case-body"><dl class="facts"><div><dt>preconditions</dt><dd>${escapeHtml(c.definition.preconditions)}</dd></div><div><dt>steps</dt><dd>${escapeHtml(c.definition.steps)}</dd></div><div><dt>actual</dt><dd>${escapeHtml(c.state === "recorded" ? c.actual : "Not recorded")}</dd></div><div><dt>proof</dt><dd>${escapeHtml(c.definition.proof)} <a class="proof-link" href="#evidence-${escapeHtml(c.definition.id)}">details</a></dd></div></dl><div class="checks-block"><p class="mini-label">Checks</p>${checkList}</div></div>
${renderCaseEvidence(c.definition.id, artifacts)}
</article>`
    })
    .join("")
  return `<div class="cases-layout">${renderCaseIndex(cases, identities)}<section class="cases">${entries}</section></div>`
}

function renderRisk(risk: RiskRow[]): string {
  if (risk.length === 0) {
    return `<p class="empty">No risk rows were recorded for this run.</p>`
  }
  const rows = risk
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.system)}</td><td>${escapeHtml(row.host)}</td><td>${escapeHtml(row.reachable)}</td><td>${escapeHtml(row.handling)}</td><td>${escapeHtml(row.verdict)}</td></tr>`,
    )
    .join("")
  return `<div class="risk-scroll"><table class="risk-table"><thead><tr><th>System</th><th>Host</th><th>Reachable</th><th>Handling</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

function buildHtml(input: ReportInput, artifacts: ArtifactStore): string {
  const counts = countStatuses(input.cases)
  const overall = overallStatus(counts)
  const reason = overallReason(input.cases)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(overall)} · ${escapeHtml(input.run.id)}</title>
<style>${DASHBOARD_STYLE}</style>
</head>
<body class="dashboard">
<div class="app-shell">
<header class="appbar"><div class="brand"><span class="brand-mark">APM</span><span><strong>Verification</strong><small>Run console</small></span></div><span class="appbar-note">Static HTML · all evidence inline</span></header>
<main class="main">
<header class="topbar"><div class="verdict-hero ${statusClass(overall)}"><span class="verdict-hero-mark" aria-hidden="true"></span><div><h1 class="verdict-hero-title">${escapeHtml(overall)}</h1><p class="verdict-hero-reason">${escapeHtml(reason)}</p></div></div><div class="run-identity"><span class="run-label">Run</span><code class="run-id">${escapeHtml(input.run.id)}</code><span class="top-count">${input.cases.length} cases</span></div></header>
${renderMeta(input.meta)}
${renderDistribution(counts)}
<section class="panel"><div class="panel-head"><h2>Cases</h2><span>${input.cases.length} entries</span></div>${renderCases(input.cases, artifacts)}</section>
<section class="panel"><div class="panel-head"><h2>Risk</h2><span>${input.risk.length} rows</span></div>${renderRisk(input.risk)}</section>
<footer class="foot"><span>report.html · offline</span><span>${counts.PASS ?? 0} passed · ${counts["NOT RUN"] ?? 0} not run</span></footer>
</main>
</div>
<script>
(() => {
  const links = Array.from(document.querySelectorAll(".case-index a"));
  const byId = new Map(links.map((link) => [String(link.getAttribute("href") ?? "").slice(1), link]));
  const cases = Array.from(byId.keys()).map((id) => document.getElementById(id)).filter(Boolean);
  if (cases.length === 0) return;
  const setActive = (id) => {
    for (const [key, link] of byId) {
      const active = key === id;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };
  const update = () => {
    let current = cases[0].id;
    for (const entry of cases) {
      if (entry.getBoundingClientRect().top <= 140) current = entry.id;
    }
    setActive(current);
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
})();
</script>
</body>
</html>
`
}

interface Builder extends ReportBuilder {
  readonly artifacts: ArtifactStore
}

export function createReportBuilder(artifacts: ArtifactStore): ReportBuilder {
  const builder: Builder = {
    artifacts,
    async build(input: ReportInput): Promise<ReportFiles> {
      const html = buildHtml(input, artifacts)
      const htmlBytes = new TextEncoder().encode(html)

      const htmlPath = path.join(input.run.dir, "report.html")
      await fs.promises.mkdir(input.run.dir, { recursive: true })
      await fs.promises.writeFile(htmlPath, htmlBytes)

      const zipEntries: Record<string, Uint8Array> = { "report.html": htmlBytes }
      const zipPath = path.join(input.run.dir, "evidence.zip")
      await fs.promises.writeFile(zipPath, new Uint8Array(fflate.zipSync(zipEntries)))

      return { html: htmlPath, zip: zipPath }
    },
  }
  return builder
}
