"use client";
import {
  unstable_Activity as Activity,
  ReactNode,
  startTransition,
  Suspense,
  use,
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useReducer,
  useState,
} from "react";
import { flushSync } from "react-dom";

const infinitePromise = new Promise<never>(() => {});
const jsxVariants = {
  instant: (
    <Suspense fallback="Loading...">
      <Use promise={infinitePromise}>Async thing</Use>
    </Suspense>
  ),
  blocking: (
    <>
      <Use promise={infinitePromise}>Async thing</Use>
    </>
  ),
};

function Use({
  promise,
  children,
}: {
  promise: Promise<any>;
  children: ReactNode;
}) {
  use(promise);
  return children;
}

export function Client({ variant }: { variant: "instant" | "blocking" }) {
  const element = jsxVariants[variant];
  return <TryRenderSync name={variant} element={element} />;
}

type ValidationResult = boolean | null;

const createValidationState = (key: number) => ({
  key,
  result: createPromiseWithResolvers<ValidationResult>(),
});

function TryRenderSync({
  name,
  element,
}: {
  name: string;
  element: ReactNode;
}) {
  const [state, setState] = useState(() => createValidationState(0));
  const reset = () => setState((prev) => createValidationState(prev.key + 1));
  const onResult = useCallback(
    (result: ValidationResult) => {
      console.debug(
        `[${name}] resolving promise`,
        result,
        state.result.promise
      );
      state.result.resolve(result);
    },
    [state.result, name]
  );

  if (typeof window === undefined) {
    return null;
  }
  console.debug("TryRenderSync", name, state.result.promise);

  return (
    <>
      <div>
        {name}{" "}
        <Suspense fallback="⚪">
          <DisplayValidationResult promise={state.result.promise} />
        </Suspense>{" "}
        <button onClick={() => reset()}>validate</button>
      </div>
      <TryRenderSyncOnce
        key={state.key}
        name={name}
        element={element}
        onResult={onResult}
      />
    </>
  );
}

function DisplayValidationResult({
  promise,
}: {
  promise: Promise<ValidationResult>;
}) {
  console.log("DisplayValidationResult", promise);
  const result = use(promise);
  return result === null ? "❓" : result ? "✅" : "❌";
}

function TryRenderSyncOnce({
  name,
  element,
  onResult,
}: {
  name: string;
  element: ReactNode;
  onResult: (result: ValidationResult) => void;
}) {
  type State =
    | { type: "initial" }
    | { type: "rendering"; value: ReactNode }
    | { type: "done" };
  const [rendered, setRendered] = useState<State>({ type: "initial" });
  const id = useId();

  // console.log(`<TryRenderSync name="${name}">`, rendered);

  const startValidating = useCallback(
    (
      element: ReactNode,
      onResult: (result: ValidationResult) => void
    ): void => {
      /** Activity isn't going to mount refs, so we find the DOM element by id. */
      const getContainer = () =>
        document.querySelector(`[data-next-validation-container="${id}"]`);

      const startRenderingContent = () =>
        setRendered({
          type: "rendering",
          value: (
            <div data-next-validation-container={id}>
              <TriggerValidation>
                <Suspense fallback={<div data-next-validation-suspense={id} />}>
                  {element}
                </Suspense>
              </TriggerValidation>
            </div>
          ),
        });

      const TriggerValidation = ({ children }: { children: ReactNode }) => {
        // <Activity> seems to delay rendering (after flushSync),
        // but if we wait for insertion effects (+1 task), it seems to be done.
        useInsertionEffect(() => {
          console.debug(`[${name}] rendering - insertion`, !!getContainer());
          setTimeout(() => {
            console.debug(
              `[${name}] rendering - insertion + 1 task`,
              !!getContainer()
            );
            validateRenderedContent();
          });
        }, []);
        return children;
      };

      const validateRenderedContent = () => {
        console.debug(`[${name}] validating rendered content`);

        const container = getContainer();
        if (!container) {
          console.error(`[${name}] container not found in document`);
          onResult(null);
          return;
        }
        console.debug(`[${name}] HTML:\n` + container.innerHTML);

        const didShowRootFallback =
          container.querySelector(`[data-next-validation-suspense="${id}"]`) !==
          null;
        if (didShowRootFallback) {
          console.log(
            `[${name}] ❌ FAIL: rendering element would block navigation`
          );
          onResult(false);
        } else {
          console.log(`[${name}] ✅ PASS`);
          onResult(true);
        }

        // we're done validating, so we can stop rendering the content.
        setRendered({ type: "done" });
      };

      // we can't flushSync from an effect, so do it in a microtask.
      queueMicrotask(() => {
        flushSync(() => {
          startTransition(() => {
            startRenderingContent();
          });
        });
        console.debug(`[${name}] after flushSync`, !!getContainer());
      });
    },
    [name, id]
  );

  useEffect(() => {
    startValidating(element, onResult);
  }, [element, onResult, startValidating]);

  return (
    <Activity mode="hidden" name={`render-sync--${name}`}>
      {rendered.type === "rendering" && rendered.value}
    </Activity>
  );
}

function createPromiseWithResolvers<T>(): PromiseWithResolvers<T> {
  // Shim of Stage 4 Promise.withResolvers proposal
  let resolve: (value: T | PromiseLike<T>) => void;
  let reject: (reason: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve: resolve!, reject: reject!, promise };
}
