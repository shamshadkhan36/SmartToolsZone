
import React, { useState, useRef, useEffect } from 'react';
import { ToolLayout } from '../../components/ToolLayout';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { 
  Upload, Type, Image as ImageIcon, MousePointer2, 
  ChevronLeft, ChevronRight, Eraser, Trash2, Save, X, 
  Pen, Palette, Undo, Highlighter 
} from 'lucide-react';

// Set worker source for PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;

type ToolType = 'select' | 'text' | 'image' | 'whiteout' | 'highlight' | 'draw';

interface Point {
  x: number;
  y: number;
}

interface Annotation {
  id: string;
  type: 'text' | 'image' | 'whiteout' | 'highlight' | 'draw';
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  fontSize?: number;
  color?: string; // Hex code
  imageSrc?: string; 
  file?: File;
  points?: Point[]; // For drawing
  strokeWidth?: number;
  page: number;
}

export const PdfEditor: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDocProxy, setPdfDocProxy] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.5); 
  
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  // Style States
  const [currentColor, setCurrentColor] = useState('#000000');
  const [currentFontSize, setCurrentFontSize] = useState(16);
  const [strokeWidth, setStrokeWidth] = useState(3);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load PDF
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
        alert("Could not load PDF. It might be password protected.");
      }
    }
  };

  // Render Page
  useEffect(() => {
    if (!pdfDocProxy || !canvasRef.current) return;

    const renderPage = async () => {
      try {
        const page = await pdfDocProxy.getPage(currentPage);
        const viewport = page.getViewport({ scale }); 
        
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
  }, [pdfDocProxy, currentPage, scale]);

  // --- Interaction Handlers ---

  const getCanvasCoords = (e: React.MouseEvent) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const { x, y } = getCanvasCoords(e);
    const newId = Date.now().toString();

    if (activeTool === 'draw') {
      setIsDrawing(true);
      const newAnn: Annotation = {
        id: newId,
        type: 'draw',
        x: 0, y: 0, // Not used for path, but required by type
        points: [{ x, y }],
        color: currentColor,
        strokeWidth: strokeWidth,
        page: currentPage
      };
      setAnnotations([...annotations, newAnn]);
      setSelectedId(newId);
    } else if (activeTool === 'text') {
      const newAnn: Annotation = {
        id: newId,
        type: 'text',
        x,
        y,
        text: 'Type here',
        fontSize: currentFontSize,
        color: currentColor,
        page: currentPage
      };
      setAnnotations([...annotations, newAnn]);
      setSelectedId(newId);
      setActiveTool('select');
    } else if (activeTool === 'whiteout' || activeTool === 'highlight') {
      const newAnn: Annotation = {
        id: newId,
        type: activeTool,
        x,
        y,
        width: 100,
        height: 30,
        page: currentPage
      };
      setAnnotations([...annotations, newAnn]);
      setSelectedId(newId);
      setActiveTool('select');
    } else if (activeTool === 'select') {
      setSelectedId(null); // Deselect if clicking empty space
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (activeTool === 'draw' && isDrawing && selectedId) {
      const { x, y } = getCanvasCoords(e);
      setAnnotations(prev => prev.map(ann => {
        if (ann.id === selectedId && ann.points) {
          return { ...ann, points: [...ann.points, { x, y }] };
        }
        return ann;
      }));
    }
  };

  const handleMouseUp = () => {
    if (isDrawing) setIsDrawing(false);
  };

  // Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const imgFile = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        const img = new Image();
        img.onload = () => {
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

  // Helper: Hex to PDF RGB
  const hexToPdfColor = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return rgb(r, g, b);
  };

  const handleUndo = () => {
    setAnnotations(prev => prev.slice(0, -1));
  };

  const deleteAnnotation = (id: string) => {
    setAnnotations(annotations.filter(a => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const updateAnnotation = (id: string, updates: Partial<Annotation>) => {
    setAnnotations(annotations.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  // Save Functionality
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

      const pages = pdfDoc.getPages();
      for (let i = 0; i < pages.length; i++) {
        const pageIndex = i + 1;
        if (annotationsByPage[pageIndex]) {
           const pdfPage = pages[i];
           const { height } = pdfPage.getSize();
           
           for (const ann of annotationsByPage[pageIndex]) {
               const pdfX = ann.x / scale;
               
               if (ann.type === 'text') {
                   const fontSize = ann.fontSize || 12;
                   const pdfY = height - (ann.y / scale) - fontSize + 4;
                   
                   pdfPage.drawText(ann.text || '', {
                       x: pdfX,
                       y: pdfY,
                       size: fontSize,
                       font: helveticaFont,
                       color: ann.color ? hexToPdfColor(ann.color) : rgb(0,0,0),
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
                       color: rgb(1, 1, 1),
                   });
               } else if (ann.type === 'highlight') {
                   const w = (ann.width || 0) / scale;
                   const h = (ann.height || 0) / scale;
                   const pdfY = height - (ann.y / scale) - h;
                   
                   pdfPage.drawRectangle({
                       x: pdfX,
                       y: pdfY,
                       width: w,
                       height: h,
                       color: rgb(1, 1, 0), // Yellow
                       opacity: 0.4
                   });
               } else if (ann.type === 'image' && ann.imageSrc) {
                   const w = (ann.width || 0) / scale;
                   const h = (ann.height || 0) / scale;
                   const pdfY = height - (ann.y / scale) - h;
                   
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
               } else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
                   // Draw paths as line segments
                   const pathColor = ann.color ? hexToPdfColor(ann.color) : rgb(0,0,0);
                   const pathWidth = (ann.strokeWidth || 3) / scale; // Scale down stroke

                   for(let j=0; j < ann.points.length - 1; j++) {
                       const p1 = ann.points[j];
                       const p2 = ann.points[j+1];
                       
                       pdfPage.drawLine({
                           start: { x: p1.x / scale, y: height - (p1.y / scale) },
                           end: { x: p2.x / scale, y: height - (p2.y / scale) },
                           thickness: pathWidth,
                           color: pathColor,
                           opacity: 1
                       });
                   }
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
      title="Free PDF Editor Online - Edit, Sign & Fill"
      description="The best free online PDF editor. Add text, images, signatures, highlights, and whiteout to your PDF documents securely in your browser."
      faqs={[
        {question: "Is this PDF Editor free?", answer: "Yes, our PDF editor is 100% free with no limits on the number of files or pages."},
        {question: "Can I sign documents?", answer: "Yes! Use the 'Draw' tool to add your signature anywhere on the PDF."},
        {question: "Is my document secure?", answer: "Absolutely. All editing happens in your browser. Your files are never uploaded to any server, ensuring complete privacy."}
      ]}
      content={
          <>
            <h3>How to Edit PDF Files Online</h3>
            <p>
                SmartToolsZone PDF Editor is a powerful, free tool that lets you modify your PDF documents without installing heavy software like Adobe Acrobat.
            </p>
            <ol>
                <li><strong>Upload:</strong> Click the upload button to select your PDF file.</li>
                <li><strong>Edit:</strong> Use the toolbar to add text, images, signatures, or cover up sensitive information with the eraser.</li>
                <li><strong>Download:</strong> Click "Save" to apply your changes and download the modified PDF instantly.</li>
            </ol>

            <h3>Features</h3>
            <ul>
                <li><strong>Add Text:</strong> Fill out forms or add notes anywhere on the page. Customize font size and color.</li>
                <li><strong>Sign PDF:</strong> Use the "Draw" tool to create your electronic signature and place it on contracts or agreements.</li>
                <li><strong>Insert Images:</strong> Add logos, photos, or stamps to your document.</li>
                <li><strong>Highlight & Annotate:</strong> Use the highlighter tool to emphasize important text.</li>
                <li><strong>Whiteout / Eraser:</strong> Cover up mistakes or private information with a white overlay.</li>
            </ul>

            <h3>Why use an Online PDF Editor?</h3>
            <p>
                Traditional desktop software can be expensive and slow. Our cloud-based (client-side) editor gives you the essential features you need—filling forms, signing, and annotating—completely free and instantly accessible from any device.
            </p>
          </>
      }
    >
      <div className="space-y-6 select-none">
        {!file ? (
          <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center bg-slate-50 dark:bg-slate-900">
            <input type="file" id="pdf-upload" accept="application/pdf" onChange={handleFileChange} className="hidden" />
            <label htmlFor="pdf-upload" className="cursor-pointer flex flex-col items-center gap-4">
               <Upload size={48} className="text-brand-500" />
               <span className="font-bold dark:text-white text-xl">Click to Upload PDF</span>
               <span className="text-slate-500">or drag and drop file here</span>
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
             {/* Toolbar */}
             <div className="sticky top-20 z-20 bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-md">
                 
                 {/* Top Row: Tools */}
                 <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100 dark:border-slate-700">
                     <div className="flex items-center gap-1">
                         <button onClick={() => setActiveTool('select')} className={`p-2 rounded-lg ${activeTool === 'select' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:text-slate-300'}`} title="Select">
                             <MousePointer2 size={18} />
                         </button>
                         <button onClick={() => setActiveTool('text')} className={`p-2 rounded-lg ${activeTool === 'text' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:text-slate-300'}`} title="Text">
                             <Type size={18} />
                         </button>
                         <button onClick={() => setActiveTool('draw')} className={`p-2 rounded-lg ${activeTool === 'draw' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:text-slate-300'}`} title="Draw/Sign">
                             <Pen size={18} />
                         </button>
                         <button onClick={() => setActiveTool('highlight')} className={`p-2 rounded-lg ${activeTool === 'highlight' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:text-slate-300'}`} title="Highlight">
                             <Highlighter size={18} />
                         </button>
                         <button onClick={() => setActiveTool('whiteout')} className={`p-2 rounded-lg ${activeTool === 'whiteout' ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100 dark:text-slate-300'}`} title="Whiteout">
                             <Eraser size={18} />
                         </button>
                         <label className="cursor-pointer p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300" title="Add Image">
                             <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                             <ImageIcon size={18} />
                         </label>
                         
                         <div className="w-px h-6 bg-slate-200 mx-1"></div>
                         
                         <button onClick={handleUndo} className="p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300" title="Undo">
                             <Undo size={18} />
                         </button>
                     </div>

                     <div className="flex items-center gap-2">
                         <button disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)} className="p-1 hover:bg-slate-100 rounded disabled:opacity-30 dark:text-slate-300"><ChevronLeft size={20} /></button>
                         <span className="text-sm font-mono dark:text-slate-300">{currentPage} / {totalPages}</span>
                         <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-1 hover:bg-slate-100 rounded disabled:opacity-30 dark:text-slate-300"><ChevronRight size={20} /></button>
                         
                         <button onClick={savePdf} disabled={isProcessing} className="flex items-center gap-2 px-4 py-1.5 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 text-sm ml-2">
                            {isProcessing ? 'Saving...' : <><Save size={16}/> Save</>}
                         </button>
                     </div>
                 </div>

                 {/* Bottom Row: Properties (Dynamic) */}
                 <div className="flex items-center gap-4 px-2 h-8 text-sm">
                     {activeTool === 'text' && (
                         <>
                            <div className="flex items-center gap-2">
                                <span className="text-slate-500">Size:</span>
                                <input type="number" value={currentFontSize} onChange={e => setCurrentFontSize(Number(e.target.value))} className="w-16 p-1 border rounded dark:bg-slate-900 dark:text-white" />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-slate-500">Color:</span>
                                <input type="color" value={currentColor} onChange={e => setCurrentColor(e.target.value)} className="w-6 h-6 p-0 border-0 rounded cursor-pointer" />
                            </div>
                         </>
                     )}
                     
                     {activeTool === 'draw' && (
                         <>
                             <div className="flex items-center gap-2">
                                <span className="text-slate-500">Thickness:</span>
                                <input type="range" min="1" max="10" value={strokeWidth} onChange={e => setStrokeWidth(Number(e.target.value))} className="w-24 accent-brand-600" />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-slate-500">Color:</span>
                                <input type="color" value={currentColor} onChange={e => setCurrentColor(e.target.value)} className="w-6 h-6 p-0 border-0 rounded cursor-pointer" />
                            </div>
                         </>
                     )}

                     {(activeTool === 'select' && selectedId) && (
                         <div className="flex items-center gap-2 text-slate-500 ml-auto">
                            <span>Item Selected</span>
                            <button onClick={() => deleteAnnotation(selectedId)} className="text-red-500 hover:bg-red-50 p-1 rounded flex items-center gap-1">
                                <Trash2 size={14}/> Delete
                            </button>
                         </div>
                     )}
                     
                     {activeTool === 'select' && !selectedId && <span className="text-slate-400 italic">Select an item to edit or drag</span>}
                 </div>
             </div>

             {/* Workspace */}
             <div className="relative overflow-auto bg-slate-200 dark:bg-slate-900/50 p-8 rounded-xl border border-slate-300 dark:border-slate-800 min-h-[600px] flex justify-center">
                 <div 
                    ref={containerRef}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    className={`relative shadow-2xl bg-white ${activeTool === 'draw' ? 'cursor-crosshair' : activeTool === 'select' ? 'cursor-default' : 'cursor-text'}`}
                    style={{ width: canvasRef.current?.width || 'auto', height: canvasRef.current?.height || 'auto' }}
                 >
                     <canvas ref={canvasRef} className="block pointer-events-none" />

                     {/* Annotation Layer */}
                     <svg className="absolute inset-0 pointer-events-none" style={{ width: '100%', height: '100%' }}>
                        {annotations.filter(a => a.page === currentPage && a.type === 'draw').map(ann => (
                           <polyline 
                              key={ann.id}
                              points={ann.points?.map(p => `${p.x},${p.y}`).join(' ')}
                              fill="none"
                              stroke={ann.color || '#000'}
                              strokeWidth={ann.strokeWidth || 2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                           />
                        ))}
                     </svg>

                     {annotations.filter(a => a.page === currentPage && a.type !== 'draw').map(ann => (
                         <div
                            key={ann.id}
                            className={`absolute group hover:ring-1 hover:ring-blue-300 ${selectedId === ann.id ? 'ring-2 ring-blue-500 z-10' : ''}`}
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
                                // Drag Logic
                                const startX = e.clientX;
                                const startY = e.clientY;
                                const startLeft = ann.x;
                                const startTop = ann.y;
                                
                                const handleMove = (me: MouseEvent) => {
                                    updateAnnotation(ann.id, { 
                                        x: startLeft + (me.clientX - startX), 
                                        y: startTop + (me.clientY - startY) 
                                    });
                                };
                                const handleUp = () => {
                                    window.removeEventListener('mousemove', handleMove);
                                    window.removeEventListener('mouseup', handleUp);
                                };
                                window.addEventListener('mousemove', handleMove);
                                window.addEventListener('mouseup', handleUp);
                            }}
                         >
                             {selectedId === ann.id && (
                                 <button onClick={(e) => { e.stopPropagation(); deleteAnnotation(ann.id); }} className="absolute -top-3 -right-3 bg-red-500 text-white rounded-full p-1 shadow hover:bg-red-600 z-20">
                                     <X size={12} />
                                 </button>
                             )}

                             {ann.type === 'text' && (
                                 <input
                                    type="text"
                                    value={ann.text}
                                    onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                                    className="bg-transparent border-none outline-none p-1 font-sans"
                                    style={{ 
                                        fontSize: ann.fontSize, 
                                        color: ann.color, 
                                        minWidth: '50px' 
                                    }}
                                    autoFocus={selectedId === ann.id}
                                 />
                             )}
                             {ann.type === 'whiteout' && <div className="w-full h-full bg-white opacity-100 border border-dashed border-slate-300"></div>}
                             {ann.type === 'highlight' && <div className="w-full h-full bg-yellow-300 opacity-40 mix-blend-multiply"></div>}
                             {ann.type === 'image' && <img src={ann.imageSrc} className="w-full h-full object-contain pointer-events-none" alt="" />}
                         </div>
                     ))}
                 </div>
             </div>
          </div>
        )}
      </div>
    </ToolLayout>
  );
};
