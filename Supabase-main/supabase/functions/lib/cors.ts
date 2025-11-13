// cors.ts

// Define default CORS headers
export const defaultCorsHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*", // You might restrict this in production
};

// Define headers for OPTIONS requests
export const corsOptionsHeaders = {
  ...defaultCorsHeaders,
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Function to handle an OPTIONS (preflight) request
export function handleCorsOptionsRequest(): Response {
  return new Response(null, {
    status: 204,
    headers: corsOptionsHeaders,
  });
}

// Helper to get standard headers for successful responses
export function getSuccessHeaders(): Headers {
  return new Headers(defaultCorsHeaders);
}