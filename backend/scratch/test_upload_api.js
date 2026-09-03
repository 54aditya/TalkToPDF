import fs from 'fs';
import path from 'path';

const url = 'http://localhost:8000/api/v1/documents/upload';
const pdfPath = path.resolve('sample.pdf');

async function testUpload() {
  if (!fs.existsSync(pdfPath)) {
    console.log('Please place a sample.pdf file in the directory to test upload.');
    return;
  }

  console.log('Uploading sample.pdf...');
  const formData = new FormData();
  const fileBuffer = fs.readFileSync(pdfPath);
  const blob = new Blob([fileBuffer], { type: 'application/pdf' });
  formData.append('file', blob, 'sample.pdf');

  try {
    const res = await fetch(url, {
      method: 'POST',
      body: formData,
    });

    if (res.status === 202) {
      const data = await res.json();
      const docId = data.document._id;
      console.log(`Upload successful! Document ID: ${docId}`);

      for (let i = 0; i < 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const docResp = await fetch(`http://localhost:8000/api/v1/documents/${docId}`);
        if (docResp.status === 200) {
          const docData = await docResp.json();
          const status = docData.status;
          console.log(`Poll ${i + 1}: Status = ${status}`);
          if (status === 'processed') {
            console.log('SUCCESS: PDF parsing, embeddings generation, and Qdrant indexing completed!');
            console.log(`Summary: ${docData.summary}`);
            break;
          }
        }
      }
    } else {
      console.error(`Upload failed with status ${res.status}:`, await res.text());
    }
  } catch (e) {
    console.error('Error during upload test:', e.message);
  }
}

testUpload();
