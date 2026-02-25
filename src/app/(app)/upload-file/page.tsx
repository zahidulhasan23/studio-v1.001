import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function UploadFilePage() {
  return (
    <>
      <PageHeader
        title="Upload File"
        description="Upload and process your financial documents."
      />
      <Card>
        <CardHeader>
          <CardTitle>File Upload</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-6 text-center">
            <p className="text-muted-foreground">
              The file upload feature is temporarily unavailable due to a technical issue.
              <br />
              We are working to resolve this.
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
