import { trace, Exception, SpanStatusCode } from '@opentelemetry/api';
import { WpRestClient } from '@api/WpRestClient';
import { getConfig } from '@core/config';

const tracer = trace.getTracer('wp-react');

/**
 * Fetches posts inside an OpenTelemetry span. Spans are recorded only if the application
 * registers an OpenTelemetry tracer provider; otherwise this is a no-op wrapper.
 */
export async function instrumentedFetchPosts(params: Record<string, any>) {
  return tracer.startActiveSpan('wp-react.fetchPosts', async (span) => {
    try {
      const posts = await WpRestClient.fromConfig(getConfig()).get('/wp/v2/posts', params);
      span.setStatus({ code: SpanStatusCode.OK });
      return posts;
    } catch (error) {
      span.recordException(error as Exception);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
