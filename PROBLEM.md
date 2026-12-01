# wHACKiest Brownie Challenge 1

Commit messages drift between styles and READMEs end up generic, so a repository rarely explains what it is or how it changed. This kit fixes both inside the normal developer workflow, using git hooks and a GitHub Action.

- Inspect staged changes before each commit and classify them with the wHACKiest prefixes (whack, unbreak, polish, brainwave, experiment, blueprint, scribble, tune, checkpoint)
- Suggest a meaningful `<prefix>: <description>` message the developer can review, edit and approve
- Handle changes that are ambiguous or mix several kinds of work
- Generate and maintain a README that fits the project's category, technologies and features, using its problem statement and code
- Adapt the README's structure to the project type and keep the documentation people wrote by hand
- Run automatically when relevant changes are pushed, and work across different repositories
