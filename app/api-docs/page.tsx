import type { Metadata } from 'next';
import { ApiDocs } from '../../components/api-docs';
import './api-docs.css';

export const metadata: Metadata = {
  title: 'ButterGateway API reference — butterDB',
  description: 'Explore every ButterGateway API endpoint. Bucket and object operations, upload sessions, authentication, request examples, and an interactive API explorer.',
};

export default function ApiDocsPage() {
  return <ApiDocs />;
}
