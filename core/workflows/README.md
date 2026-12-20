# Workflows

The workflow engine accepts durable jobs, routes them to workers and records each attempt. A job can pause for approval or resume from a checkpoint after the worker exits.

## Try a local job

Run `pnpm dev` from the repository root. The default `ROLE=all` runs the API, scheduler and workers together. Use the [submission examples](../../docs/execution/workflows.md) with an authenticated fixture session.

Start with `demo.echo` and `{"message":"hello"}`. Then try `report.generate` with a resource UUID that the application can read. A machine job such as `image.checksum` also needs a paired worker.

## Where to make changes

Declare versioned job inputs and admission rules in [Jobs.ts](src/Jobs.ts). [Authority.ts](src/Authority.ts) checks access at submission, dispatch, and resumption. [Attempts.ts](src/Attempts.ts) begins and finishes local attempts and closes abandoned ones. [Leases.ts](src/Leases.ts) hands fenced claims to installed-app workers.

Use [Approvals.ts](src/Approvals.ts) for decisions tied to specific inputs. [Machines.ts](src/Machines.ts) delegates supported checksums to a [paired worker](../../apps/worker/README.md).

## Check the result

Follow the run in Console and compare its attempts. If the job remains queued, check for a worker that accepts that job type. If the input changed after approval, review the new input before approving it again.

See [workflow execution](../../docs/execution/workflows.md) and the [behavior checks](../../apps/server/test/database/Workflows.test.ts).
