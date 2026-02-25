
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UploadCloud } from 'lucide-react';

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
          <div className="flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-lg">
            <UploadCloud className="w-12 h-12 text-muted-foreground" />
            <p className="mt-4 text-center text-muted-foreground">
              Drag and drop files here, or click to select files.
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
