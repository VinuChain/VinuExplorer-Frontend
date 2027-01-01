import getErrorObjPayload from 'lib/errors/getErrorObjPayload';

// The explanation in an error response, if it is text that can be shown to the user.
export default function getServerMessage(error: unknown): string | undefined {
  const message = getErrorObjPayload<{ message?: unknown }>(error)?.message;
  return typeof message === 'string' && message.trim() ? message : undefined;
}
