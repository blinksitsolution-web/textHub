export class SendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SendError';
  }
}
