export type SecurityRuleContext = {
    path: string;
    operation: 'get' | 'list' | 'create' | 'update' | 'delete';
    requestResourceData?: any;
  };
  
  export class FirestorePermissionError extends Error {
    private context: SecurityRuleContext;
  
    constructor(context: SecurityRuleContext) {
      const message = `Firestore Permission Denied: You do not have permission to ${context.operation} the document at '${context.path}'.`;
      super(message);
      this.name = 'FirestorePermissionError';
      this.context = context;
  
      // This is for environments that support it (like V8)
      if (Error.captureStackTrace) {
        Error.captureStackTrace(this, FirestorePermissionError);
      }
    }
  
    toContextObject() {
      return {
        message: this.message,
        ...this.context,
      };
    }
  }
  