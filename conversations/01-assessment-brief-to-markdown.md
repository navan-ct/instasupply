# Converting the assessment brief to Markdown

## User

There's an `Assessment.pdf` file just above this directory. Please convert it as a properly formatted MD file and save it here as `ASSESSMENT.MD`.

## Claude

pdftotext produced nothing; read PDF directly.

I converted the PDF to Markdown and saved it as [ASSESSMENT.MD](ASSESSMENT.MD). All the text is there, organised the same way as the PDF: the header and summary table, the task and tech tags, Rules, Step 1 (the plan), Step 2 (the six things to build) and the list of what to send. I also fixed words that had been run together in the PDF text, like "Thetask" and "Writeashortplanfirst".

## User

Great! Please generate a commit message for our staged file. Don't commit.

## Claude

Only `ASSESSMENT.MD` is staged, and this will be the first commit on `main`:

```
Add build test brief as Markdown

Convert Assessment.pdf into ASSESSMENT.MD so the InstaSupply
developer build test brief can be read and versioned in the repo.
Covers the task overview, rules, the Step 1 plan requirements, the
six build items (sign in, order and pay, deliver, track, native code,
security) and the list of what to send.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

I haven't committed anything. You can delete the `Co-Authored-By` line if you don't want it.

## User

The commit message shouldn't be a summary of what you did in this session. It should only be regarding the changes in the project. Add the appropriate prefix to the message's title as well.

## Claude

```
docs: add developer build test brief

Add ASSESSMENT.MD with the full assessment requirements: the task
overview, rules, plan requirements, the six build items (sign in,
order and pay, deliver, track, native code, security) and the list
of deliverables.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

I used the `docs:` prefix because the commit only adds documentation. I still haven't committed anything.

## User

Committed and pushed. Good job.

## Claude

Thanks. Next up is the Step 1 plan, which has to be committed before any code. I can draft it with you whenever you're ready.

## User

We'll do that in another session. Bye.

## Claude

Bye, and good luck with the build test.
