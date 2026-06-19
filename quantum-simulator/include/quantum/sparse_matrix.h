#pragma once

#include "types.h"
#include <vector>
#include <unordered_map>
#include <cstdint>

namespace quantum {

class SparseMatrix {
public:
    SparseMatrix();
    SparseMatrix(Index rows, Index cols);
    
    static SparseMatrix Identity(Index n);
    static SparseMatrix KroneckerProduct(const SparseMatrix& a, const SparseMatrix& b);
    static SparseMatrix FromDense(const std::vector<std::vector<ComplexValue>>& dense);
    
    Index rows() const { return rows_; }
    Index cols() const { return cols_; }
    Index nnz() const { return values_.size(); }
    
    void set(Index row, Index col, const ComplexValue& value);
    ComplexValue get(Index row, Index col) const;
    
    std::vector<ComplexValue> multiply(const std::vector<ComplexValue>& vec) const;
    
    SparseMatrix multiply(const SparseMatrix& other) const;
    SparseMatrix adjoint() const;
    
    void applyToVector(std::vector<ComplexValue>& vec) const;
    
private:
    Index rows_;
    Index cols_;
    
    std::vector<Index> row_indices_;
    std::vector<Index> col_indices_;
    std::vector<ComplexValue> values_;
    
    std::unordered_map<Index, Index> coord_to_index_;
    
    Index getFlatIndex(Index row, Index col) const {
        return row * cols_ + col;
    }
};

} 
