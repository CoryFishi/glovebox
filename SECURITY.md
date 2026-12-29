# Security

## Report a vulnerability

Please report it privately, through GitHub, and not in a public issue or pull request:

1. Open the [Security tab](https://github.com/CoryFishi/glovebox/security) of this repository.
2. Choose "Advisories", then "Report a vulnerability".
3. Fill in the form and send it.

You can also [open the form directly](https://github.com/CoryFishi/glovebox/security/advisories/new). You need a GitHub account. The report is visible to you and the maintainers, and not to the public unless an advisory is published.

## What helps

- What somebody could do with it, and what they need for that.
- The steps to reproduce it, with pretend cars and receipts.
- Where it happens: the Windows app, the page in a browser, or the connector for Claude, with its version and your system.

Leave out full VINs, license plates, real receipts and other personal data, here too.

## What to report

Anything you suspect is a vulnerability. Two examples, and there can be many others:

- A request gets past the [list of what Glovebox may send to a car](crates/core/src/guard.rs).
- An owner's data leaves their device without them knowing.

If you aren't sure whether something is a security problem, report it privately. [Issues](https://github.com/CoryFishi/glovebox/issues/new?template=problem.yml) are for problems that clearly have nothing to do with security.
