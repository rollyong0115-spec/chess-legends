# Open-source and licensing policy

## Chess Legends project code

This repository intentionally has no root LICENSE file at this time. The project is public for collaboration and inspection, but no general permission is granted here to copy, redistribute, sublicense, or create derivative works from Chess Legends' original code. Applicable default copyright rules remain in effect.

Do not add an MIT, GPL, or other project-wide license without the project owner's explicit decision.

## Third-party software

Chess Legends uses third-party packages. Each package retains its own license and copyright terms. The package manifest alone is not a complete license audit.

- package-lock.json pins the resolved dependency tree.
- dependency-license-report.json records license metadata detected from installed dependencies.
- THIRD_PARTY_NOTICES.md provides a human-readable dependency inventory.
- The manual GitHub Actions workflow Dependency license audit regenerates these files.

The generated report is a review aid. It does not prove legal compliance, validate every license text, or determine whether a license is compatible with a particular distribution model. Review unknown, custom, dual, and copyleft licenses before shipping.

## Adding a new dependency

Before adding a package:

1. Inspect the upstream repository's actual LICENSE or COPYING file.
2. Check the package manifest's license metadata and its transitive dependencies.
3. Preserve required notices and attribution.
4. Review copyleft and other non-permissive terms before bundling code into the website.
5. Update the lockfile and regenerate the notices inventory.

This policy is operational guidance, not legal advice. Obtain qualified legal advice for material licensing questions, especially before commercial distribution.
