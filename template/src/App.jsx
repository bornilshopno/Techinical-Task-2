
import Contact from './components/Contact'
import Heading from './components/Heading'

function App() {


  return (
 <div className='p-6'>
      
      <section className='px-6 py-12 text-center border-b-1 bg-blue' >
        {/* style={{ padding: "48px 24px", textAlign: "center", borderBottom: "1px solid #eee" }} */}
        <Heading />
      </section>

      <section className='p-6 max-w-[800px] my-12 mx-auto'>
        <h2>About</h2>
        <p>This is a small generated site.</p>
        <Contact />
      </section>
    </div>
  )
}

export default App
