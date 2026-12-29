import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { BackButtonCloseOnMount, dismissActiveInput } from "@/hooks/useBackButtonClose";

function Dialog({ ...props }) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}
function DialogTrigger({ ...props }) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}
function DialogPortal({ ...props }) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}
function DialogClose({ ...props }) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, onPointerDown, ...props }) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      onPointerDown={(e) => {
        dismissActiveInput();
        onPointerDown?.(e);
      }}
      className={cn(
        "fixed inset-0 z-50",
        "bg-[var(--overlay)] backdrop-blur-[8px]",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
        "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        "duration-200 ease-out",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ref,
  onPointerDownOutside,
  onEscapeKeyDown,
  ...props
}) {
  const innerRef = React.useRef(null);
  const setRefs = React.useCallback(
    (node) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Blur focused inputs synchronously BEFORE unmount so mobile keyboards always close
  React.useLayoutEffect(() => {
    const node = innerRef.current;
    return () => {
      dismissActiveInput(node);
    };
  }, []);

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setRefs}
        data-slot="dialog-content"
        onPointerDownOutside={(e) => {
          dismissActiveInput(innerRef.current);
          onPointerDownOutside?.(e);
        }}
        onEscapeKeyDown={(e) => {
          dismissActiveInput(innerRef.current);
          onEscapeKeyDown?.(e);
        }}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 grid grid-cols-1 min-w-0 w-full max-w-lg h-fit max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden",
          "gap-4 rounded-t-3xl rounded-b-none border-b-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]",
          "sm:inset-0 sm:m-auto sm:w-[calc(100%-1.5rem)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl sm:border-b sm:p-6",
          "bg-[var(--surface)] border border-[var(--border)]",
          "text-[var(--foreground)]",
          "shadow-[0_32px_80px_-24px_rgba(0,0,0,.35),0_8px_24px_-12px_var(--glow)]",
          "data-[state=open]:animate-in data-[state=closed]:animate-out",
          "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "data-[state=closed]:zoom-out-90 data-[state=open]:zoom-in-90",
          "data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4",
          "data-[state=open]:duration-300 data-[state=closed]:duration-200 ease-out",
          "outline-none focus:outline-none",
          className,
        )}
        {...props}
      >
        <BackButtonCloseOnMount
          onClose={() => {
            document.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "Escape",
                bubbles: true,
                cancelable: true,
              }),
            );
          }}
        />
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className={cn(
              "absolute top-4 right-4 z-10",
              "w-8 h-8 rounded-full flex items-center justify-center",
              "text-[var(--muted-foreground)]",
              "hover:text-[var(--foreground)] hover:bg-[var(--surface-2)]",
              "transition-colors duration-200 active:scale-[.94]",
              "outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40",
              "disabled:pointer-events-none",
              "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:w-4 [&_svg]:h-4",
            )}
          >
            <XIcon strokeWidth={2} />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-1.5 text-center sm:text-left",
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-display text-lg font-semibold leading-none tracking-tight text-[var(--foreground)]",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-[var(--muted-foreground)]", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
