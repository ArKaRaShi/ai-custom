---
name: Verification Report
description: A personal verification report for exploring results and evidence.
colors:
  primary: "#365c50"
  secondary: "#a34e37"
  tertiary: "#72577d"
  canvas: "#f2eee6"
  surface: "#fffdf8"
  text: "#262c28"
  muted: "#667085"
  border: "#e4e7ec"
  success: "#067647"
  failure: "#b42318"
  blocked: "#b54708"
typography:
  headline:
    fontFamily: "Georgia, Times New Roman, serif"
    fontSize: "clamp(2.8rem, 5.5vw, 5rem)"
    fontWeight: 400
    lineHeight: 1
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    lineHeight: 1.45
  label:
    fontFamily: "ui-monospace, monospace"
    fontSize: "12px"
rounded:
  panel: "0"
  case: "12px"
  pill: "999px"
spacing:
  panel-gap: "18px"
  case-gap: "14px"
components:
  panel:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.panel}"
  case:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.case}"
---

# Design System: Verification Report

## Overview

**Creative North Star: "Review Studio"**

A warm, calm workspace makes it inviting to explore verification evidence. Deep green framing, paper-toned surfaces, and expressive serif headings give the review a distinct identity while keeping case status and details legible.

## Colors

Green frames the review, with individual colors providing case identity. Status uses green for pass, red for failure, amber for blocked, and muted gray for incomplete results. Light surfaces and dark text support the report's evidence-heavy content.

## Typography

Serif type gives verdicts and case titles prominence, supported by system sans-serif for explanatory text. Monospace text distinguishes identifiers, labels, metadata, and technical evidence. The verdict scales with the viewport.

## Layout

The report leads with the overall verdict and run information, followed by status distribution, cases, and risk. Cases use a sticky index beside the detail list. At 760px and below the index becomes a horizontally scrolling row. At 460px and below case facts stack vertically.

## Elevation & Depth

Paper-toned surfaces and restrained borders distinguish cases from the warm canvas.

## Shapes

Panels and case cards use rounded corners. Verdicts use pill shapes, while evidence media and controls have smaller radii.

## Components

### Verdict

A large status label and colored mark communicate the overall result. Case verdicts pair status text with a tinted pill.

### Case navigation

The sticky index links to individual cases. Each link shows an identifier and status, and the active case receives its identity tint.

### Case and evidence

Each case groups its title, verdict, facts, checks, and expandable evidence. Images and video use the available case width and a maximum height of 620px.

## Do's and Don'ts

- Do preserve visible text labels alongside status colors.
- Do keep evidence accessible in the offline report.
