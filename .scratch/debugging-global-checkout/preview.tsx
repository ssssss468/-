import React from 'react'
import {createRoot} from 'react-dom/client'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import DebuggingExecutionPanel from '../../client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel'
import './preview.css'

const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <main className="mx-auto max-w-md space-y-3 p-3">
      <h1>隔离调试用户流程</h1>
      <DebuggingExecutionPanel ticketId="demo" readOnly={location.search.includes("readonly")} />
    </main>
  </QueryClientProvider>
)

