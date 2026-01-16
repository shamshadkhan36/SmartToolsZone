
import React, { useState, useRef, useEffect } from 'react';
import { ToolLayout } from '../../components/ToolLayout';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Upload, Download, Type, Image as ImageIcon, MousePointer2, ChevronLeft, ChevronRight, Eraser, Trash2, Save, X } from 'lucide-react';

// Set worker source for PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;

type ToolType = 'select' | 'text' | 'image' | 'whiteout';

interface Annotation {
  id: string;
  type: 'text' | 'image' | 'whiteout';
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  fontSize?: number;
  imageSrc?: string; // base64
  file?: File;
  page: number; // 1-based index
}

export const PdfEditor: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDocProxy, setPdfDocProxy] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.0); // View scale
  
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  const [isProcessing, setIsProcessing] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load PDF for Viewing (PDF.js)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setFile(f);
      setAnnotations([]);
      
      const buffer = await f.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument(new Uint8Array(buffer));
      
      try {
        const doc = await loadingTask.promise;
        setPdfDocProxy(doc);
        setTotalPages(doc.numPages);
        setCurrentPage(1);
      } catch (err) {
        console.error("Error loading PDF:", err);
        alert("Could not load PDF. It might be password protected or corrupted.");
      }
    }
  };

  // Render Page
  useEffect(() => {
    if (!pdfDocProxy || !canvasRef.current) return;

    const renderPage = async () => {
      try {
        const page = await pdfDocProxy.getPage(currentPage);
        const viewport = page.getViewport({ scale: 1.5 }); // Render at higher quality
        setScale(1.5);

        const canvas = canvasRef.current!;
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        if (context) {
          await page.render({ canvasContext: context, viewport }).promise;
        }
      } catch (err) {
        console.error("Render error:", err);
      }
    };
    
    renderPage();
  }, [pdfDocProxy, currentPage]);

  // Handle Add Text / Whiteout click on canvas
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'select' || activeTool === 'image') return;
    
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const newId = Date.now().toString();

    if (activeTool === 'text') {
      const newAnn: Annotation = {
        id: newId,
        type: 'text',
        x,
        y,
        text: 'Type here',
        fontSize: 16,
        page: currentPage
      };
      setAnnotations([...annotations, newAnn]);
      setSelectedId(newId);
      setActiveTool('select'); // Switch back to select after placing
    } else if (activeTool === 'whiteout') {
      const newAnn: Annotation = {
        id: newId,
        type: 'whiteout',
        x,
        y,
        width: 100,
        height: 30,
        page: currentPage
      };
      setAnnotations([...annotations, newAnn]);
      setSelectedId(newId);
      setActiveTool('select');
    }
  };

  // Handle Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const imgFile = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        const img = new Image();
        img.onload = () => {
           // Default placement center
           const newId = Date.now().toString();
           const newAnn: Annotation = {
              id: newId,
              type: 'image',
              x: 50,
              y: 50,
              width: 150,
              height: 150 * (img.height / img.width),
              imageSrc: evt.target?.result as string,
              file: imgFile,
              page: currentPage
           };
           setAnnotations([...annotations, newAnn]);
           setSelectedId(newId);
           setActiveTool('select');
        };
        img.src = evt.target?.result as string;
      };
      reader.readAsDataURL(imgFile);
    }
  };

  // Update Annotation Position (Simple Dragging)
  const updateAnnotation = (id: string, updates: Partial<Annotation>) => {
    setAnnotations(annotations.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  // Delete Annotation
  const deleteAnnotation = (id: string) => {
    setAnnotations(annotations.filter(a => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  // Save PDF
  const savePdf = async () => {
    if (!file) return;
    setIsProcessing(true);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Group annotations by page
      const annotationsByPage: Record<number, Annotation[]> = {};
      annotations.forEach(a => {
        if (!annotationsByPage[a.page]) annotationsByPage[a.page] = [];
        annotationsByPage[a.page].push(a);
      });

      // Process each page
      const pages = pdfDoc.getPages();
      for (let i = 0; i < pages.length; i++) {
        const pageIndex = i + 1; // 1-based for our logic
        if (annotationsByPage[pageIndex]) {
           const pdfPage = pages[i];
           const { width, height } = pdfPage.getSize();
           
           // We rendered at 1.5 scale. So we need to divide UI coords by 1.5
           // Also PDF coords are bottom-left origin. UI is top-left.
           
           for (const ann of annotationsByPage[pageIndex]) {
               const pdfX = ann.x / scale;
               // PDF Y = Page Height - (UI Y / Scale) - (Height of object if top-anchored)
               // For Text: PDF Y is baseline. UI Y is top.
               // Let's approximate: PDF Y = Height - (ann.y / scale) - fontSize
               
               if (ann.type === 'text') {
                   const fontSize = ann.fontSize || 12;
                   const pdfY = height - (ann.y / scale) - fontSize + 4; // adjustment
                   
                   pdfPage.drawText(ann.text || '', {
                       x: pdfX,
                       y: pdfY,
                       size: fontSize,
                       font: helveticaFont,
                       color: rgb(0, 0, 0),
                   });
               } else if (ann.type === 'whiteout') {
                   const w = (ann.width || 0) / scale;
                   const h = (ann.height || 0) / scale;
                   const pdfY = height - (ann.y / scale) - h;
                   
                   pdfPage.drawRectangle({
                       x: pdfX,
                       y: pdfY,
                       width: w,
                       height: h,
                       color: rgb(1, 1, 1), // White
                   });
               } else if (ann.type === 'image' && ann.imageSrc) {
                   const w = (ann.width || 0) / scale;
                   const h = (ann.height || 0) / scale;
                   const pdfY = height - (ann.y / scale) - h;
                   
                   // Embed image
                   let embeddedImage;
                   if (ann.imageSrc.startsWith('data:image/png')) {
                       embeddedImage = await pdfDoc.embedPng(ann.imageSrc);
                   } else {
                       embeddedImage = await pdfDoc.embedJpg(ann.imageSrc);
                   }
                   
                   pdfPage.drawImage(embeddedImage, {
                       x: pdfX,
                       y: pdfY,
                       width: w,
                       height: h
                   });
               }
           }
        }
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `edited-${file.name}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (e) {
      console.error(e);
      alert("Error saving PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolLayout
      toolId="pdf-editor"
      title="PDF Editor (Add Text & Images)"
      description="Edit PDFs in your browser: Add text, insert images, fill forms, or whiteout sensitive info."
      faqs={[
        {question: "Can I edit existing text?", answer: "PDF text is not editable like a Word doc. Use the 'Eraser' (Whiteout) tool to cover old text, then add new text on top."},
        {question: "Is it secure?", answer: "Yes, all editing happens in your browser. Files are not uploaded to a server."}
      ]}
    >
      <div className="space-y-6 select-none">
        {!file ? (
          <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center bg-slate-50 dark:bg-slate-900">
            <input type="file" id="pdf-upload" accept="application/pdf" onChange={handleFileChange} className="hidden" />
            <label htmlFor="pdf-upload" className="cursor-pointer flex flex-col items-center gap-4">
               <Upload size={48} className="text-brand-500" />
               <span className="font-bold dark:text-white text-xl">Click to Upload PDF</span>
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
             {/* Toolbar */}
             <div className="sticky top-20 z-20 flex flex-wrap items-center justify-between bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm gap-4">
                 <div className="flex items-center gap-2">
                     <button 
                        onClick={() => setActiveTool('select')}
                        className={`p-2 rounded-lg flex items-center gap-2 ${activeTool === 'select' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300' : 'hover:bg-slate-100 dark:hover:bg-slate-700 dark:text-slate-300'}`}
                        title="Select Tool"
                     >
                         <MousePointer2 size={18} /> Select
                     </button>
                     <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                     <button 
                        onClick={() => setActiveTool('text')}
                        className={`p-2 rounded-lg flex items-center gap-2 ${activeTool === 'text' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300' : 'hover:bg-slate-100 dark:hover:bg-slate-700 dark:text-slate-300'}`}
                        title="Add Text"
                     >
                         <Type size={18} /> Text
                     </button>
                     <button 
                        onClick={() => setActiveTool('whiteout')}
                        className={`p-2 rounded-lg flex items-center gap-2 ${activeTool === 'whiteout' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300' : 'hover:bg-slate-100 dark:hover:bg-slate-700 dark:text-slate-300'}`}
                        title="Eraser (Whiteout)"
                     >
                         <Eraser size={18} /> Eraser
                     </button>
                     <label className={`cursor-pointer p-2 rounded-lg flex items-center gap-2 ${activeTool === 'image' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:hover:bg-slate-700 dark:text-slate-300'}`}>
                         <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                         <ImageIcon size={18} /> Image
                     </label>
                 </div>

                 <div className="flex items-center gap-4">
                     <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 rounded-lg p-1">
                         <button 
                            disabled={currentPage <= 1} 
                            onClick={() => setCurrentPage(p => p - 1)}
                            className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded disabled:opacity-30 dark:text-white"
                         >
                            <ChevronLeft size={20} />
                         </button>
                         <span className="text-sm font-mono w-16 text-center dark:text-white">{currentPage} / {totalPages}</span>
                         <button 
                            disabled={currentPage >= totalPages} 
                            onClick={() => setCurrentPage(p => p + 1)}
                            className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded disabled:opacity-30 dark:text-white"
                         >
                            <ChevronRight size={20} />
                         </button>
                     </div>

                     <button 
                        onClick={savePdf}
                        disabled={isProcessing}
                        className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 shadow-sm disabled:opacity-50"
                     >
                        {isProcessing ? 'Saving...' : <><Save size={18}/> Save</>}
                     </button>
                 </div>
             </div>

             {/* Workspace */}
             <div className="relative overflow-auto bg-slate-200 dark:bg-slate-900/50 p-8 rounded-xl border border-slate-300 dark:border-slate-800 min-h-[600px] flex justify-center">
                 {/* Canvas Container */}
                 <div 
                    ref={containerRef}
                    onClick={handleCanvasClick}
                    className="relative shadow-2xl bg-white cursor-crosshair"
                    style={{ width: canvasRef.current?.width || 'auto', height: canvasRef.current?.height || 'auto' }}
                 >
                     <canvas ref={canvasRef} className="block pointer-events-none" />

                     {/* Annotation Overlays */}
                     {annotations.filter(a => a.page === currentPage).map(ann => (
                         <div
                            key={ann.id}
                            className={`absolute group hover:ring-2 hover:ring-brand-400 ${selectedId === ann.id ? 'ring-2 ring-brand-600 z-10' : ''}`}
                            style={{
                                left: ann.x,
                                top: ann.y,
                                width: ann.width ? ann.width : 'auto',
                                height: ann.height ? ann.height : 'auto',
                                cursor: activeTool === 'select' ? 'move' : 'default'
                            }}
                            onMouseDown={(e) => {
                                if (activeTool !== 'select') return;
                                e.stopPropagation();
                                setSelectedId(ann.id);
                                // Simple Drag Logic
                                const startX = e.clientX;
                                const startY = e.clientY;
                                const startLeft = ann.x;
                                const startTop = ann.y;
                                
                                const handleMouseMove = (me: MouseEvent) => {
                                    const dx = me.clientX - startX;
                                    const dy = me.clientY - startY;
                                    updateAnnotation(ann.id, { x: startLeft + dx, y: startTop + dy });
                                };
                                const handleMouseUp = () => {
                                    window.removeEventListener('mousemove', handleMouseMove);
                                    window.removeEventListener('mouseup', handleMouseUp);
                                };
                                window.addEventListener('mousemove', handleMouseMove);
                                window.addEventListener('mouseup', handleMouseUp);
                            }}
                         >
                             {/* Delete Button */}
                             {selectedId === ann.id && (
                                 <button 
                                    onClick={(e) => { e.stopPropagation(); deleteAnnotation(ann.id); }}
                                    className="absolute -top-3 -right-3 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 z-20"
                                 >
                                     <X size={12} />
                                 </button>
                             )}

                             {/* Content Render */}
                             {ann.type === 'text' && (
                                 <input
                                    type="text"
                                    value={ann.text}
                                    onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                                    className="bg-transparent border-none outline-none text-black p-1 font-sans"
                                    style={{ fontSize: ann.fontSize, minWidth: '100px' }}
                                    autoFocus={selectedId === ann.id}
                                 />
                             )}
                             {ann.type === 'whiteout' && (
                                 <div className="w-full h-full bg-white border border-slate-200 opacity-90"></div>
                             )}
                             {ann.type === 'image' && (
                                 <img src={ann.imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
                             )}
                         </div>
                     ))}
                 </div>
             </div>
             
             <div className="text-center text-sm text-slate-500">
                 Tip: Select "Text" or "Eraser" and click on the page to edit. Use "Select" tool to drag items.
             </div>
          </div>
        )}
      </div>
    </ToolLayout>
  );
};
