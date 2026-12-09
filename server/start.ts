// Set production mode before loading the server entry point.
process.env.NODE_ENV = 'production';
await import('./index.ts');
