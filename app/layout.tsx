import type { Metadata } from 'next';
import '@xyflow/react/dist/style.css';
import 'katex/dist/katex.min.css';
import './globals.css';
export const metadata: Metadata = {title:'ark — learn deeply, connect everything',description:'Your personal universe of interconnected knowledge.'};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>}
