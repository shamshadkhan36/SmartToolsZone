
import React, { useState } from 'react';
import { ToolLayout } from '../../components/ToolLayout';
import { Copy, Trash2, CheckCircle, AlertTriangle, Code, Minimize, Maximize } from 'lucide-react';

export const JsonFormatter: React.FC = () => {
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'idle', msg: string }>({ type: 'idle', msg: '' });
  
  const validateJson = () => {
    if(!input.trim()) {
        setStatus({ type: 'idle', msg: '' });
        return false;
    }
    try {
      JSON.parse(input);
      setStatus({ type: 'success', msg: 'Valid JSON' });
      return true;
    } catch (e: any) {
      setStatus({ type: 'error', msg: e.message || 'Invalid JSON' });
      return false;
    }
  };

  const formatJson = () => {
    if (validateJson()) {
      const parsed = JSON.parse(input);
      setInput(JSON.stringify(parsed, null, 4));
    }
  };

  const minifyJson = () => {
    if (validateJson()) {
      const parsed = JSON.parse(input);
      setInput(JSON.stringify(parsed));
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(input);
    setStatus({ type: 'success', msg: 'Copied to clipboard!' });
    setTimeout(() => setStatus({ type: 'idle', msg: '' }), 2000);
  };

  return (
    <ToolLayout
      toolId="json-formatter"
      title="JSON Formatter & Validator"
      description="Validate, beautify, and minify your JSON data instantly. Debug errors and format code for readability."
      faqs={[
          {question: "Is my JSON data sent to a server?", answer: "No. All validation and formatting happens locally in your browser using JavaScript. Your data is private."},
          {question: "What does Minify do?", answer: "Minify removes all unnecessary whitespace and newlines, making the file size smaller for storage or transmission."}
      ]}
    >
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap gap-3 justify-between items-center bg-slate-100 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
           <div className="flex gap-2">
                <button 
                    onClick={validateJson} 
                    className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg border border-slate-300 dark:border-slate-600 font-medium text-sm transition-colors"
                >
                    <CheckCircle size={16} className="text-green-500"/> Validate
                </button>
                <button 
                    onClick={formatJson} 
                    className="flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm"
                >
                    <Maximize size={16}/> Beautify
                </button>
                <button 
                    onClick={minifyJson} 
                    className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium text-sm transition-colors"
                >
                    <Minimize size={16}/> Minify
                </button>
           </div>
           
           <div className="flex gap-2">
               <button 
                    onClick={handleCopy} 
                    className="p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    title="Copy to Clipboard"
               >
                   <Copy size={18} />
               </button>
               <button 
                    onClick={() => { setInput(''); setStatus({ type: 'idle', msg: '' }); }} 
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                    title="Clear"
               >
                   <Trash2 size={18} />
               </button>
           </div>
        </div>
        
        {/* Editor Area */}
        <div className="relative">
          <div className="absolute top-0 left-0 w-full h-8 bg-gradient-to-b from-black/5 to-transparent pointer-events-none rounded-t-lg"></div>
          <textarea
            value={input}
            onChange={(e) => { setInput(e.target.value); setStatus({ type: 'idle', msg: '' }); }}
            placeholder="Paste your JSON here..."
            className={`w-full h-[500px] p-6 font-mono text-sm border rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-blue-100 focus:outline-none focus:ring-2 resize-none leading-relaxed ${
                status.type === 'error' 
                ? 'border-red-500 focus:ring-red-500 bg-red-50/10' 
                : status.type === 'success'
                ? 'border-green-500 focus:ring-green-500'
                : 'border-slate-300 dark:border-slate-600 focus:ring-brand-500'
            }`}
            spellCheck={false}
          />
          
          {/* Status Bar Overlay */}
          <div className={`absolute bottom-4 right-4 px-4 py-2 rounded-lg text-sm font-medium shadow-lg flex items-center gap-2 transition-all duration-300 transform ${status.type === 'idle' ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
          } ${
              status.type === 'error' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-100' : 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-100'
          }`}>
              {status.type === 'error' ? <AlertTriangle size={16}/> : <CheckCircle size={16}/>}
              {status.msg}
          </div>
        </div>
      </div>
    </ToolLayout>
  );
};
